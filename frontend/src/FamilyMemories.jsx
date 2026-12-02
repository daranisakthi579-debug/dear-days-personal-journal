
import { useEffect, useState } from 'react'
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where
} from 'firebase/firestore'
import { db } from './firebase'
import './FamilyMemories.css'

const CLOUD_NAME = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME
const UPLOAD_PRESET = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET

const occasions = [
  'Everyday Moment',
  'Birthday',
  'Family Trip',
  'Festival',
  'Celebration',
  'Achievement',
  'Family Gathering',
  'Other Special Moment'
]

const moods = [
  'Happy',
  'Excited',
  'Grateful',
  'Peaceful',
  'Funny',
  'Emotional',
  'Love'
]

function formatDate(date) {
  if (!date) return ''

  return new Date(`${date}T00:00:00`).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  })
}

function FamilyMemories({ user }) {
  const [familyId, setFamilyId] = useState('')
  const [familyLoading, setFamilyLoading] = useState(true)
  const [memories, setMemories] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const [editingId, setEditingId] = useState(null)
  const [title, setTitle] = useState('')
  const [date, setDate] = useState(
    new Date().toISOString().split('T')[0]
  )
  const [description, setDescription] = useState('')
  const [mood, setMood] = useState('Happy')
  const [occasion, setOccasion] = useState('Everyday Moment')
  const [selectedImage, setSelectedImage] = useState(null)
  const [imagePreview, setImagePreview] = useState('')
  const [existingImageUrl, setExistingImageUrl] = useState('')

  const [selectedYear, setSelectedYear] = useState('all')

  // Find the family ID for the signed-in user.
  useEffect(() => {
    if (!user) {
      setFamilyId('')
      setFamilyLoading(false)
      return
    }

    let cancelled = false

    async function findFamily() {
      setFamilyLoading(true)
      setError('')

      try {
        const acceptedQuery = query(
          collection(db, 'familyInvites'),
          where('acceptedBy', '==', user.uid)
        )

        const acceptedSnapshot = await getDocs(acceptedQuery)

        if (!cancelled && !acceptedSnapshot.empty) {
          setFamilyId(acceptedSnapshot.docs[0].data().familyId)
          setFamilyLoading(false)
          return
        }

        const ownFamilySnapshot = await getDoc(
          doc(db, 'families', user.uid)
        )

        if (!cancelled && ownFamilySnapshot.exists()) {
          setFamilyId(user.uid)
        } else if (!cancelled) {
          setFamilyId('')
          setError('You are not connected to a family yet.')
        }
      } catch (err) {
        console.error('Family lookup error:', err)

        if (!cancelled) {
          setError('Could not find your family. Please refresh and try again.')
        }
      } finally {
        if (!cancelled) setFamilyLoading(false)
      }
    }

    findFamily()

    return () => {
      cancelled = true
    }
  }, [user])

  // Listen for shared memories in real time.
  useEffect(() => {
    if (!familyId) {
      setMemories([])
      setLoading(false)
      return
    }

    setLoading(true)

    const memoriesRef = collection(
      db,
      'families',
      familyId,
      'sharedMemories'
    )

    const memoriesQuery = query(
      memoriesRef,
      orderBy('date', 'desc')
    )

    const unsubscribe = onSnapshot(
      memoriesQuery,
      (snapshot) => {
        setMemories(
          snapshot.docs.map((memoryDoc) => ({
            id: memoryDoc.id,
            ...memoryDoc.data()
          }))
        )
        setLoading(false)
      },
      (err) => {
        console.error('Shared memories listener error:', err)
        setError('Could not load family memories. Please check your connection and rules.')
        setLoading(false)
      }
    )

    return () => unsubscribe()
  }, [familyId])

  function resetForm() {
    setTitle('')
    setDate(new Date().toISOString().split('T')[0])
    setDescription('')
    setMood('Happy')
    setOccasion('Everyday Moment')
    setSelectedImage(null)
    setImagePreview('')
    setExistingImageUrl('')
    setEditingId(null)
  }

  function handleImageChange(event) {
    const file = event.target.files?.[0]
    if (!file) return

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Please choose a JPG, PNG or WEBP image.')
      event.target.value = ''
      return
    }

    if (file.size > 5 * 1024 * 1024) {
      setError('Please choose an image smaller than 5 MB.')
      event.target.value = ''
      return
    }

    setError('')
    setSelectedImage(file)
    setImagePreview(URL.createObjectURL(file))
  }

  async function uploadImage() {
    if (!selectedImage) return existingImageUrl

    if (!CLOUD_NAME || !UPLOAD_PRESET) {
      throw new Error('Cloudinary settings are missing. Check your .env.local file.')
    }

    const formData = new FormData()
    formData.append('file', selectedImage)
    formData.append('upload_preset', UPLOAD_PRESET)
    formData.append('folder', 'dear-days/family-memories')

    const response = await fetch(
      `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/image/upload`,
      {
        method: 'POST',
        body: formData
      }
    )

    const result = await response.json()

    if (!response.ok) {
      throw new Error(result.error?.message || 'Photo upload failed.')
    }

    return result.secure_url
  }

  async function handleSubmit(event) {
    event.preventDefault()

    if (!title.trim() || !date || !description.trim()) {
      setError('Please enter a title, date and description.')
      return
    }

    if (!familyId) {
      setError('Your family could not be found.')
      return
    }

    setSaving(true)
    setError('')

    try {
      const imageUrl = await uploadImage()

      const memoryData = {
        title: title.trim(),
        date,
        description: description.trim(),
        mood,
        occasion,
        imageUrl,
        updatedAt: serverTimestamp()
      }

      const memoriesRef = collection(
        db,
        'families',
        familyId,
        'sharedMemories'
      )

      if (editingId) {
        await updateDoc(
          doc(db, 'families', familyId, 'sharedMemories', editingId),
          memoryData
        )
      } else {
        await addDoc(memoriesRef, {
          ...memoryData,
          createdBy: user.uid,
          createdByEmail: user.email || '',
          createdAt: serverTimestamp()
        })
      }

      resetForm()
    } catch (err) {
      console.error('Saving family memory failed:', err)
      setError(err.message || 'Could not save this memory.')
    } finally {
      setSaving(false)
    }
  }

  function handleEdit(memory) {
    setEditingId(memory.id)
    setTitle(memory.title || '')
    setDate(memory.date || new Date().toISOString().split('T')[0])
    setDescription(memory.description || '')
    setMood(memory.mood || 'Happy')
    setOccasion(memory.occasion || 'Everyday Moment')
    setExistingImageUrl(memory.imageUrl || '')
    setImagePreview(memory.imageUrl || '')
    setSelectedImage(null)

    document.getElementById('family-memory-form')?.scrollIntoView({
      behavior: 'smooth',
      block: 'start'
    })
  }

  async function handleDelete(memoryId) {
    const confirmed = window.confirm(
      'Are you sure you want to delete this shared family memory?'
    )

    if (!confirmed) return

    try {
      await deleteDoc(
        doc(db, 'families', familyId, 'sharedMemories', memoryId)
      )

      if (editingId === memoryId) resetForm()
    } catch (err) {
      console.error('Deleting family memory failed:', err)
      setError('Could not delete this memory. Please try again.')
    }
  }

  // Organize memories by year and month.
  const filteredMemories = memories.filter((memory) => {
    if (selectedYear === 'all') return true
    return memory.date?.startsWith(`${selectedYear}-`)
  })

  const groupedMemories = filteredMemories.reduce((groups, memory) => {
    if (!memory.date) return groups

    const year = memory.date.slice(0, 4)
    const month = memory.date.slice(5, 7)

    if (!groups[year]) groups[year] = {}
    if (!groups[year][month]) groups[year][month] = []

    groups[year][month].push(memory)

    return groups
  }, {})

  const years = [...new Set(
    memories
      .filter((memory) => memory.date)
      .map((memory) => memory.date.slice(0, 4))
  )].sort((a, b) => b.localeCompare(a))

  const specialMemories = filteredMemories.filter(
    (memory) =>
      memory.occasion &&
      memory.occasion !== 'Everyday Moment'
  )

  if (familyLoading) {
    return (
      <section className="family-memories-section">
        <p className="family-loading">Finding your family...</p>
      </section>
    )
  }

  if (!familyId) {
    return (
      <section className="family-memories-section" id="family-memories">
        <div className="family-heading">
          <span className="family-eyebrow">OUR LITTLE WORLD</span>
          <h2>Family Memories ❤️</h2>
          <p>Keep your favourite moments together.</p>
        </div>
        <p className="family-message">
          {error || 'Join a family to start sharing memories.'}
        </p>
      </section>
    )
  }

  return (
    <section className="family-memories-section" id="family-memories">
      <div className="family-heading">
        <span className="family-eyebrow">OUR LITTLE WORLD</span>
        <h2>Our Family Timeline ❤️</h2>
        <p>
          Every year has a story. Every month has a memory.
          Let's keep them together.
        </p>
      </div>

      {error && (
        <div className="family-error" role="alert">
          {error}
        </div>
      )}

      <form
        id="family-memory-form"
        className="family-memory-form"
        onSubmit={handleSubmit}
      >
        <h3>{editingId ? 'Edit a family memory ✏️' : 'Add a family memory ✨'}</h3>

        <div className="family-form-grid">
          <div className="family-field">
            <label htmlFor="familyTitle">Memory title</label>
            <input
              id="familyTitle"
              type="text"
              placeholder="Our beautiful day..."
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              maxLength={100}
              required
            />
          </div>

          <div className="family-field">
            <label htmlFor="familyDate">Memory date</label>
            <input
              id="familyDate"
              type="date"
              value={date}
              onChange={(event) => setDate(event.target.value)}
              required
            />
          </div>

          <div className="family-field">
            <label htmlFor="familyMood">How did it feel?</label>
            <select
              id="familyMood"
              value={mood}
              onChange={(event) => setMood(event.target.value)}
            >
              {moods.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </div>

          <div className="family-field">
            <label htmlFor="familyOccasion">What was the occasion?</label>
            <select
              id="familyOccasion"
              value={occasion}
              onChange={(event) => setOccasion(event.target.value)}
            >
              {occasions.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="family-field">
          <label htmlFor="familyDescription">Tell your story</label>
          <textarea
            id="familyDescription"
            placeholder="Write about this special moment..."
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            rows="4"
            maxLength={3000}
            required
          />
        </div>

        <div className="family-field">
          <label htmlFor="familyPhoto">Add a family photo (optional)</label>
          <input
            id="familyPhoto"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleImageChange}
          />
          <small>JPG, PNG or WEBP · Maximum 5 MB</small>
        </div>

        {imagePreview && (
          <div className="family-image-preview">
            <img src={imagePreview} alt="Family memory preview" />
            <button
              type="button"
              className="family-remove-photo"
              onClick={() => {
                setSelectedImage(null)
                setImagePreview('')
                setExistingImageUrl('')
              }}
            >
              Remove photo
            </button>
          </div>
        )}

        <div className="family-form-actions">
          <button type="submit" disabled={saving}>
            {saving
              ? 'Saving...'
              : editingId
                ? 'Update Memory'
                : 'Save Family Memory ❤️'}
          </button>

          {editingId && (
            <button
              type="button"
              className="family-cancel-button"
              onClick={resetForm}
            >
              Cancel
            </button>
          )}
        </div>
      </form>

      {/* Special moments section */}
      <div className="special-moments-section">
        <div className="timeline-section-heading">
          <span>✨</span>
          <div>
            <h3>Our Special Moments</h3>
            <p>Celebrations, trips and days worth remembering.</p>
          </div>
        </div>

        {specialMemories.length === 0 ? (
          <div className="special-empty">
            No special occasions yet. Choose an occasion when adding a memory!
          </div>
        ) : (
          <div className="special-moments-list">
            {specialMemories.map((memory) => (
              <div className="special-moment-item" key={memory.id}>
                <span className="special-moment-icon">🌟</span>
                <div>
                  <strong>{memory.title}</strong>
                  <span>{memory.occasion} · {formatDate(memory.date)}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Year filter */}
      <div className="timeline-filter">
        <div>
          <h3>Our Memories Through the Years 📖</h3>
          <p>Travel back through your family story.</p>
        </div>

        <select
          value={selectedYear}
          onChange={(event) => setSelectedYear(event.target.value)}
          aria-label="Filter memories by year"
        >
          <option value="all">All Years</option>
          {years.map((year) => (
            <option key={year} value={year}>{year}</option>
          ))}
        </select>
      </div>

      {loading ? (
        <p className="family-loading">Loading your memories...</p>
      ) : memories.length === 0 ? (
        <div className="family-empty">
          <span>🌷</span>
          <h3>Your family timeline is waiting!</h3>
          <p>Add your first shared memory above.</p>
        </div>
      ) : filteredMemories.length === 0 ? (
        <div className="family-empty">
          <h3>No memories found for {selectedYear}</h3>
          <p>Try selecting another year.</p>
        </div>
      ) : (
        <div className="family-timeline">
          {Object.entries(groupedMemories)
            .sort(([yearA], [yearB]) => yearB.localeCompare(yearA))
            .map(([year, months]) => (
              <div className="timeline-year" key={year}>
                <div className="timeline-year-heading">
                  <span className="timeline-year-dot">✦</span>
                  <h2>{year}</h2>
                  <span className="timeline-year-line"></span>
                </div>

                {Object.entries(months)
                  .sort(([monthA], [monthB]) => monthB.localeCompare(monthA))
                  .map(([month, monthMemories]) => {
                    const monthName = new Date(
                      Number(year),
                      Number(month) - 1,
                      1
                    ).toLocaleDateString('en-IN', { month: 'long' })

                    return (
                      <div className="timeline-month" key={`${year}-${month}`}>
                        <div className="timeline-month-heading">
                          <span className="timeline-month-dot"></span>
                          <h3>{monthName}</h3>
                          <span>{monthMemories.length} {monthMemories.length === 1 ? 'memory' : 'memories'}</span>
                        </div>

                        <div className="family-memory-grid">
                          {monthMemories.map((memory) => (
                            <article className="family-memory-card" key={memory.id}>
                              {memory.imageUrl ? (
                                <img
                                  className="family-memory-photo"
                                  src={memory.imageUrl}
                                  alt={memory.title || 'Family memory'}
                                  loading="lazy"
                                />
                              ) : (
                                <div className="family-no-photo">
                                  <span>💗</span>
                                  <small>A memory to treasure</small>
                                </div>
                              )}

                              <div className="family-memory-content">
                                <span className="family-memory-mood">
                                  {memory.mood || 'Happy'}
                                </span>

                                {memory.occasion &&
                                  memory.occasion !== 'Everyday Moment' && (
                                    <span className="family-special-badge">
                                      ✨ {memory.occasion}
                                    </span>
                                  )}

                                <h3>{memory.title}</h3>

                                <time dateTime={memory.date}>
                                  {formatDate(memory.date)}
                                </time>

                                <p>{memory.description}</p>

                                <small className="family-memory-author">
                                  Added by {memory.createdByEmail || 'A family member'}
                                </small>

                                <div className="family-card-actions">
                                  <button
                                    type="button"
                                    onClick={() => handleEdit(memory)}
                                  >
                                    Edit
                                  </button>
                                  <button
                                    type="button"
                                    className="family-delete-button"
                                    onClick={() => handleDelete(memory.id)}
                                  >
                                    Delete
                                  </button>
                                </div>
                              </div>
                            </article>
                          ))}
                        </div>
                      </div>
                    )
                  })}
              </div>
            ))}
        </div>
      )}
    </section>
  )
}

export default FamilyMemories
