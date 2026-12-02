
import { useState, useEffect } from 'react'

import {
  collection,
  addDoc,
  onSnapshot,
  query,
  orderBy,
  serverTimestamp,
  updateDoc,
  deleteDoc,
  doc
} from 'firebase/firestore'

import {
  onAuthStateChanged,
  signOut
} from 'firebase/auth'

import { auth, db } from './firebase'
import Auth from './Auth'
import FamilyCalendar from './FamilyCalendar'
import FamilyInvite from './FamilyInvite'
import FamilyMemories from './FamilyMemories'
import FamilyOnThisDay from './FamilyOnThisDay'

import './App.css'

function App() {
  // Authentication states
  const [user, setUser] = useState(null)
  const [authLoading, setAuthLoading] = useState(true)

  // Memory form states
  const [title, setTitle] = useState('')
  const [date, setDate] = useState('')
  const [mood, setMood] = useState('Happy')
  const [story, setStory] = useState('')
  const [category, setCategory] = useState('Other')
  const [categoryFilter, setCategoryFilter] = useState('All')

  const categories = [
    'College Life',
    'Family',
    'Travel',
    'Birthdays',
    'Personal Thoughts',
    'Achievements',
    'Other'
  ]

  // Photo states
  const [selectedImage, setSelectedImage] = useState(null)
  const [imagePreview, setImagePreview] = useState('')
  const [existingImageUrl, setExistingImageUrl] = useState('')

  // Saved memories
  const [memories, setMemories] = useState([])
  const [memoryError, setMemoryError] = useState('')
  const [editingId, setEditingId] = useState(null)
  const [isSaving, setIsSaving] = useState(false)

  // Quotes & Thoughts
  const [quoteType, setQuoteType] = useState('thought')
  const [quoteText, setQuoteText] = useState('')
  const [quoteAuthor, setQuoteAuthor] = useState('')
  const [quoteStyle, setQuoteStyle] = useState('blush')
  const [quotes, setQuotes] = useState([])
  const [quoteError, setQuoteError] = useState('')
  const [isSavingQuote, setIsSavingQuote] = useState(false)
  const [editingQuoteId, setEditingQuoteId] = useState(null)

  const quoteStyles = [
    { value: 'blush', label: 'Blush pink' },
    { value: 'cream', label: 'Soft cream' },
    { value: 'lavender', label: 'Lavender' },
    { value: 'sage', label: 'Sage green' }
  ]

  // On This Day
  const today = new Date()
  const todayMonth = String(today.getMonth() + 1).padStart(2, '0')
  const todayDay = String(today.getDate()).padStart(2, '0')

  const pastMemories = memories.filter((memory) => {
    if (!memory.date) return false

    const [, month, day] = memory.date.split('-')
    const year = Number(memory.date.split('-')[0])

    return (
      month === todayMonth &&
      day === todayDay &&
      year < today.getFullYear()
    )
  })

  // Check logged-in user
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser)
      setAuthLoading(false)
    })

    return () => unsubscribe()
  }, [])

  // Load memories from Firestore
  useEffect(() => {
    if (!user) {
      setMemories([])
      return
    }

    const memoriesRef = collection(
      db,
      'users',
      user.uid,
      'memories'
    )

    const memoriesQuery = query(
      memoriesRef,
      orderBy('createdAt', 'desc')
    )

    const unsubscribe = onSnapshot(
      memoriesQuery,
      (snapshot) => {
        const savedMemories = snapshot.docs.map((document) => ({
          id: document.id,
          ...document.data()
        }))

        setMemories(savedMemories)
        setMemoryError('')
      },
      (error) => {
        console.error('Error loading memories:', error)
        setMemoryError('Could not load your memories.')
      }
    )

    return () => unsubscribe()
  }, [user])

  // Load saved quotes and thoughts from Firestore
  useEffect(() => {
    if (!user) {
      setQuotes([])
      return
    }

    const quotesRef = collection(
      db,
      'users',
      user.uid,
      'quotesThoughts'
    )

    const quotesQuery = query(
      quotesRef,
      orderBy('createdAt', 'desc')
    )

    const unsubscribe = onSnapshot(
      quotesQuery,
      (snapshot) => {
        setQuotes(
          snapshot.docs.map((document) => ({
            id: document.id,
            ...document.data()
          }))
        )
        setQuoteError('')
      },
      (error) => {
        console.error('Error loading quotes and thoughts:', error)
        setQuoteError('Could not load your quotes and thoughts. Check your Firestore rules.')
      }
    )

    return () => unsubscribe()
  }, [user])

  // Logout
  const handleLogout = async () => {
    try {
      await signOut(auth)
    } catch (error) {
      console.error('Logout error:', error)
    }
  }

  // Reset memory form
  const resetForm = () => {
    setTitle('')
    setDate('')
    setMood('Happy')
    setStory('')
    setCategory('Other')
    setSelectedImage(null)
    setImagePreview('')
    setExistingImageUrl('')
    setEditingId(null)

    const imageInput = document.getElementById('memoryImage')

    if (imageInput) {
      imageInput.value = ''
    }
  }

  // Select photo
  const handleImageChange = (e) => {
    const file = e.target.files[0]

    if (!file) return

    const allowedTypes = [
      'image/jpeg',
      'image/png',
      'image/webp'
    ]

    if (!allowedTypes.includes(file.type)) {
      setMemoryError('Please select a JPG, PNG or WEBP image.')
      e.target.value = ''
      return
    }

    if (file.size > 5 * 1024 * 1024) {
      setMemoryError('Photo size must be less than 5 MB.')
      e.target.value = ''
      return
    }

    setMemoryError('')
    setSelectedImage(file)
    setImagePreview(URL.createObjectURL(file))
  }

  // Upload photo to Cloudinary
  const uploadImageToCloudinary = async (imageFile) => {
    const cloudName = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME
    const uploadPreset = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET

    if (!cloudName || !uploadPreset) {
      throw new Error('Cloudinary configuration is missing.')
    }

    const formData = new FormData()

    formData.append('file', imageFile)
    formData.append('upload_preset', uploadPreset)

    const response = await fetch(
      `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
      {
        method: 'POST',
        body: formData
      }
    )

    const result = await response.json()

    if (!response.ok) {
      console.error('Cloudinary error:', result)
      throw new Error(
        result.error?.message || 'Photo upload failed.'
      )
    }

    return result.secure_url
  }

  // Save or update memory
  const handleSaveMemory = async (e) => {
    e.preventDefault()

    if (!user) return

    setMemoryError('')
    setIsSaving(true)

    try {
      // Keep the existing photo if no new photo is selected
      let imageUrl = existingImageUrl

      // Upload newly selected photo
      if (selectedImage) {
        imageUrl = await uploadImageToCloudinary(selectedImage)
      }

      if (editingId) {
        // Update existing memory
        const memoryRef = doc(
          db,
          'users',
          user.uid,
          'memories',
          editingId
        )

        await updateDoc(memoryRef, {
          title,
          date,
          mood,
          story,
          category,
          imageUrl
        })

        alert('Your memory has been updated! ♡')
      } else {
        // Save new memory
        await addDoc(
          collection(db, 'users', user.uid, 'memories'),
          {
            title,
            date,
            mood,
            story,
            category,
            imageUrl,
            createdAt: serverTimestamp()
          }
        )

        alert('Your memory has been saved! ♡')
      }

      resetForm()

    } catch (error) {
      console.error('Error saving memory:', error)

      setMemoryError(
        error.message || 'Could not save your memory. Please try again.'
      )
    } finally {
      setIsSaving(false)
    }
  }

  // Edit memory
  const handleEditMemory = (memory) => {
    setEditingId(memory.id)
    setTitle(memory.title)
    setDate(memory.date)
    setMood(memory.mood)
    setStory(memory.story)
    setCategory(memory.category || 'Other')

    setSelectedImage(null)
    setExistingImageUrl(memory.imageUrl || '')
    setImagePreview(memory.imageUrl || '')
    setMemoryError('')

    const imageInput = document.getElementById('memoryImage')

    if (imageInput) {
      imageInput.value = ''
    }

    document.getElementById('write-memory')?.scrollIntoView({
      behavior: 'smooth'
    })
  }

  // Delete memory
  const handleDeleteMemory = async (memoryId) => {
    const confirmDelete = window.confirm(
      'Are you sure you want to delete this memory?'
    )

    if (!confirmDelete) return

    try {
      await deleteDoc(
        doc(db, 'users', user.uid, 'memories', memoryId)
      )

      if (editingId === memoryId) {
        resetForm()
      }

      alert('Memory deleted successfully.')

    } catch (error) {
      console.error('Error deleting memory:', error)
      setMemoryError('Could not delete your memory.')
    }
  }

  // Reset quote/thought form
  const resetQuoteForm = () => {
    setQuoteType('thought')
    setQuoteText('')
    setQuoteAuthor('')
    setQuoteStyle('blush')
    setEditingQuoteId(null)
    setQuoteError('')
  }

  // Save or update a quote/thought
  const handleSaveQuote = async (e) => {
    e.preventDefault()
    if (!user) return

    setQuoteError('')
    setIsSavingQuote(true)

    const quoteData = {
      type: quoteType,
      text: quoteText.trim(),
      author: quoteType === 'quote' ? quoteAuthor.trim() : '',
      style: quoteStyle,
      updatedAt: serverTimestamp()
    }

    try {
      if (editingQuoteId) {
        await updateDoc(
          doc(db, 'users', user.uid, 'quotesThoughts', editingQuoteId),
          quoteData
        )
        alert('Your quote/thought has been updated! ♡')
      } else {
        await addDoc(
          collection(db, 'users', user.uid, 'quotesThoughts'),
          {
            ...quoteData,
            createdAt: serverTimestamp()
          }
        )
        alert('Saved to your Quotes & Thoughts collection! ♡')
      }

      resetQuoteForm()
    } catch (error) {
      console.error('Error saving quote/thought:', error)
      setQuoteError(error.message || 'Could not save this entry. Please try again.')
    } finally {
      setIsSavingQuote(false)
    }
  }

  // Edit a saved quote/thought
  const handleEditQuote = (item) => {
    setEditingQuoteId(item.id)
    setQuoteType(item.type || 'thought')
    setQuoteText(item.text || '')
    setQuoteAuthor(item.author || '')
    setQuoteStyle(item.style || 'blush')
    setQuoteError('')
    document.getElementById('quotes-thoughts')?.scrollIntoView({
      behavior: 'smooth'
    })
  }

  // Delete a saved quote/thought
  const handleDeleteQuote = async (quoteId) => {
    if (!window.confirm('Are you sure you want to delete this entry?')) return

    try {
      await deleteDoc(
        doc(db, 'users', user.uid, 'quotesThoughts', quoteId)
      )
      if (editingQuoteId === quoteId) resetQuoteForm()
    } catch (error) {
      console.error('Error deleting quote/thought:', error)
      setQuoteError('Could not delete this entry.')
    }
  }

  // Create a shareable quote-card image and offer WhatsApp sharing
  const handleShareQuote = async (item) => {
    const canvas = document.createElement('canvas')
    canvas.width = 1200
    canvas.height = 1200
    const context = canvas.getContext('2d')

    const palettes = {
      blush: ['#f8e5e7', '#fff8f5', '#9b5c70'],
      cream: ['#f5eedf', '#fffaf0', '#8b7051'],
      lavender: ['#eee8f4', '#faf7ff', '#78618e'],
      sage: ['#e7eee5', '#f8fbf6', '#617b62']
    }
    const palette = palettes[item.style] || palettes.blush

    const gradient = context.createLinearGradient(0, 0, 1200, 1200)
    gradient.addColorStop(0, palette[0])
    gradient.addColorStop(1, palette[1])
    context.fillStyle = gradient
    context.fillRect(0, 0, 1200, 1200)

    context.strokeStyle = palette[2]
    context.globalAlpha = 0.45
    context.lineWidth = 4
    context.strokeRect(65, 65, 1070, 1070)
    context.globalAlpha = 1

    context.fillStyle = palette[2]
    context.textAlign = 'center'
    context.font = '36px Georgia'
    context.fillText('DEAR DAYS  ♡', 600, 190)

    const words = item.text.split(/\s+/)
    const lines = []
    let line = ''
    context.font = '52px Georgia'
    const maxWidth = 900

    words.forEach((word) => {
      const testLine = line ? `${line} ${word}` : word
      if (context.measureText(testLine).width > maxWidth && line) {
        lines.push(line)
        line = word
      } else {
        line = testLine
      }
    })
    if (line) lines.push(line)

    const lineHeight = 76
    const maxLines = 8
    const visibleLines = lines.slice(0, maxLines)
    const startY = 600 - ((visibleLines.length - 1) * lineHeight) / 2

    context.fillStyle = '#493d40'
    context.font = '52px Georgia'
    visibleLines.forEach((text, index) => {
      context.fillText(text, 600, startY + index * lineHeight, maxWidth)
    })

    if (item.type === 'quote' && item.author) {
      context.fillStyle = palette[2]
      context.font = 'italic 34px Georgia'
      context.fillText(`— ${item.author}`, 600, Math.min(930, startY + visibleLines.length * lineHeight + 75))
    }

    context.fillStyle = palette[2]
    context.font = '30px Georgia'
    context.fillText('a little thought to keep ♡', 600, 1040)

    canvas.toBlob(async (blob) => {
      if (!blob) {
        alert('Could not create the quote card. Please try again.')
        return
      }

      const file = new File([blob], 'dear-days-card.png', { type: 'image/png' })
      const shareText = `${item.text}${item.type === 'quote' && item.author ? ` — ${item.author}` : ''}\n\nShared from Dear Days ♡`

      try {
        if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({
            title: 'A little thought from Dear Days',
            text: shareText,
            files: [file]
          })
        } else {
          const downloadUrl = URL.createObjectURL(blob)
          const downloadLink = document.createElement('a')
          downloadLink.href = downloadUrl
          downloadLink.download = 'dear-days-card.png'
          downloadLink.click()
          URL.revokeObjectURL(downloadUrl)
          window.open(`https://wa.me/?text=${encodeURIComponent(shareText)}`, '_blank', 'noopener,noreferrer')
          alert('Your quote card was downloaded. Attach dear-days-card.png in WhatsApp to send the image.')
        }
      } catch (error) {
        if (error.name !== 'AbortError') {
          console.error('Sharing error:', error)
          alert('Sharing was not completed. You can try again.')
        }
      }
    }, 'image/png')
  }

  // Loading screen
  if (authLoading) {
    return <p>Loading Dear Days...</p>
  }

  // Show login page if user is not logged in
  if (!user) {
    return <Auth />
  }

  return (
    <div className="app">

      {/* Navigation */}
      <nav className="navbar">
        <a className="brand" href="#">
          Dear Days <span>♡</span>
        </a>

        <div className="nav-links">
          <a href="#home">Home</a>
          <a href="#journal">My Journal</a>
          <a href="#memories">Memories</a>
          <a href="#quotes-thoughts">Quotes & Thoughts</a>
          <a href="#family">Family</a>
          <a href="#about">About</a>
          <a href="#family-on-this-day">Family On This Day</a>
          <a href="#family-calendar">Family Calendar</a>
        </div>

        <button
          type="button"
          className="nav-button logout-button"
          onClick={handleLogout}
        >
          Logout ↗
        </button>
      </nav>

      <main>

        {/* Hero Section */}
        <section className="hero-section" id="home">
          <div className="hero-content">
            <p className="eyebrow">
              ✿ A LITTLE PLACE JUST FOR YOU
            </p>

            <h1>
              Your life is a story.<br />
              <span>Make every day</span><br />
              worth remembering.
            </h1>

            <p className="hero-description">
              A private little corner to collect your thoughts,
              beautiful moments, dreams and everything that makes
              your life yours.
            </p>

            <div className="hero-actions">
              <a href="#journal" className="primary-button">
                Start your journal →
              </a>

              <a href="#memories" className="secondary-button">
                Explore memories
              </a>
            </div>
          </div>

          <div className="hero-art">
            <div className="sun"></div>
            <div className="flower">✿</div>

            <div className="note-card">
              <span className="note-date">A NOTE TO SELF</span>

              <h2>
                Remember to<br />
                enjoy the little<br />
                things in life.
              </h2>

              <div className="note-heart">♡</div>
              <span className="note-footer">with love, always</span>
            </div>

            <div className="sparkle sparkle-one">✧</div>
            <div className="sparkle sparkle-two">✦</div>
            <div className="tiny-flower">✿</div>
          </div>
        </section>

        {/* Write Memory Section */}
        <section className="write-section" id="write-memory">

          <div className="write-heading">
            <p className="eyebrow">
              PRESERVE YOUR LITTLE MOMENTS
            </p>

            <h2>Write a Memory ✎</h2>

            <p>
              Every little moment deserves a place in your story.
            </p>
          </div>

          <form
            className="memory-form"
            onSubmit={handleSaveMemory}
          >

            {memoryError && (
              <p className="auth-error">{memoryError}</p>
            )}

            <label>Memory Title</label>

            <input
              type="text"
              placeholder="Give your memory a name..."
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />

            <label>Date</label>

            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
            />

            <label>How are you feeling?</label>

            <select
              value={mood}
              onChange={(e) => setMood(e.target.value)}
            >
              <option>Happy</option>
              <option>Excited</option>
              <option>Grateful</option>
              <option>Peaceful</option>
              <option>Sad</option>
              <option>Thoughtful</option>
            </select>

            <label htmlFor="memoryCategory">Memory Category</label>

            <select
              id="memoryCategory"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              <option value="College Life">🎓 College Life</option>
              <option value="Family">👨‍👩‍👧 Family</option>
              <option value="Travel">🧳 Travel</option>
              <option value="Birthdays">🎂 Birthdays</option>
              <option value="Personal Thoughts">💭 Personal Thoughts</option>
              <option value="Achievements">🏆 Achievements</option>
              <option value="Other">🌷 Other</option>
            </select>

            {/* Photo Upload */}
            <label htmlFor="memoryImage">
              Add a Photo 📸
            </label>

            <input
              type="file"
              id="memoryImage"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleImageChange}
            />

            {/* Photo Preview */}
            {imagePreview && (
              <div className="image-preview-container">
                <p>Photo Preview</p>

                <img
                  src={imagePreview}
                  alt="Selected memory"
                  className="memory-photo-preview"
                />

                <button
                  type="button"
                  className="delete-button"
                  onClick={() => {
                    setSelectedImage(null)
                    setImagePreview('')
                    setExistingImageUrl('')

                    const imageInput =
                      document.getElementById('memoryImage')

                    if (imageInput) {
                      imageInput.value = ''
                    }
                  }}
                >
                  Remove Photo
                </button>
              </div>
            )}

            <label>Your Story</label>

            <textarea
              placeholder="Write everything you want to remember..."
              value={story}
              onChange={(e) => setStory(e.target.value)}
              rows="5"
              required
            />

            <button
              type="submit"
              className="save-button"
              disabled={isSaving}
            >
              {isSaving
                ? 'Saving your memory...'
                : editingId
                  ? 'Update Memory ♡'
                  : 'Save My Memory ♡'}
            </button>

            {editingId && (
              <button
                type="button"
                className="cancel-button"
                onClick={resetForm}
                disabled={isSaving}
              >
                Cancel Editing
              </button>
            )}

          </form>
        </section>

        {/* On This Day */}
        <section className="today-section" id="on-this-day">

          <div>
            <p className="eyebrow">
              A MOMENT TO LOOK BACK ✨
            </p>

            <h2>On This Day ♡</h2>

            <p className="section-description">
              Little memories from your past, waiting to make you smile again.
            </p>
          </div>

          {pastMemories.length > 0 ? (
            <div className="saved-grid">

              {pastMemories.map((memory) => {
                const memoryYear = Number(memory.date.split('-')[0])
                const yearsAgo = today.getFullYear() - memoryYear

                return (
                  <article className="saved-card" key={memory.id}>

                    <span>
                      🌷 {yearsAgo} {yearsAgo === 1 ? 'year' : 'years'} ago
                    </span>

                    {memory.imageUrl && (
                      <img
                        src={memory.imageUrl}
                        alt={memory.title}
                        className="memory-photo"
                      />
                    )}

                    <h3>{memory.title}</h3>

                    <p className="saved-date">{memory.date}</p>

                    <p>{memory.story}</p>

                    <span>💗 {memory.mood}</span>

                  </article>
                )
              })}

            </div>
          ) : (
            <div className="memory-highlight">
              <span className="memory-emoji">🌸</span>

              <div>
                <span className="memory-label">
                  YOUR MEMORY SPACE
                </span>

                <h3>No memories from this day yet!</h3>

                <p>
                  Your past memories will appear here on their special date.
                  Keep collecting beautiful moments.
                </p>
              </div>
            </div>
          )}

        </section>

        {/* Display Saved Memories */}
        {memories.length > 0 && (
          <section className="saved-section">

            <p className="eyebrow">
              YOUR LITTLE COLLECTION
            </p>

            <h2>My Memories ♡</h2>

            <label htmlFor="categoryFilter">Find memories by category</label>
            <select
              id="categoryFilter"
              className="category-filter"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
            >
              <option value="All">All categories</option>
              {categories.map((item) => (
                <option key={item} value={item}>{item}</option>
              ))}
            </select>

            <div className="saved-grid">

              {memories.filter((memory) => categoryFilter === 'All' || (memory.category || 'Other') === categoryFilter).map((memory) => (
                <article
                  className="saved-card"
                  key={memory.id}
                >

                  <span>
                    {memory.mood === 'Happy' ? '😊' : '💗'} {memory.mood}
                  </span>

                  <p className="memory-category">
                    {memory.category || '🌷 Other'}
                  </p>

                  {memory.imageUrl && (
                    <img
                      src={memory.imageUrl}
                      alt={memory.title}
                      className="memory-photo"
                    />
                  )}

                  <h3>{memory.title}</h3>

                  <p className="saved-date">
                    {memory.date}
                  </p>

                  <p>{memory.story}</p>

                  <div className="memory-actions">

                    <button
                      type="button"
                      className="edit-button"
                      onClick={() => handleEditMemory(memory)}
                    >
                      ✎ Edit
                    </button>

                    <button
                      type="button"
                      className="delete-button"
                      onClick={() => handleDeleteMemory(memory.id)}
                    >
                      🗑 Delete
                    </button>

                  </div>

                </article>
              ))}

            </div>
          </section>
        )}

        {/* Quotes & Thoughts */}
        <section className="quotes-section" id="quotes-thoughts">
          <div className="write-heading">
            <p className="eyebrow">WORDS TO KEEP CLOSE ✨</p>
            <h2>Quotes & Thoughts ♡</h2>
            <p>Save the words that inspire you and the thoughts that feel like you.</p>
          </div>

          <form className="memory-form quote-form" onSubmit={handleSaveQuote}>
            {quoteError && <p className="auth-error">{quoteError}</p>}

            <label htmlFor="quoteType">What would you like to save?</label>
            <select
              id="quoteType"
              value={quoteType}
              onChange={(e) => {
                setQuoteType(e.target.value)
                setQuoteAuthor('')
              }}
            >
              <option value="thought">✍️ My own thought</option>
              <option value="quote">💬 Favourite quote</option>
            </select>

            <label htmlFor="quoteText">
              {quoteType === 'quote' ? 'The quote' : 'Your thought'}
            </label>
            <textarea
              id="quoteText"
              rows="5"
              placeholder={quoteType === 'quote' ? 'Write your favourite quote...' : 'Write what is on your mind...'}
              value={quoteText}
              onChange={(e) => setQuoteText(e.target.value)}
              maxLength={500}
              required
            />

            {quoteType === 'quote' && (
              <>
                <label htmlFor="quoteAuthor">Author name</label>
                <input
                  id="quoteAuthor"
                  type="text"
                  placeholder="Who said this quote?"
                  value={quoteAuthor}
                  onChange={(e) => setQuoteAuthor(e.target.value)}
                  maxLength={100}
                />
              </>
            )}

            <label htmlFor="quoteStyle">Choose your card style</label>
            <select
              id="quoteStyle"
              value={quoteStyle}
              onChange={(e) => setQuoteStyle(e.target.value)}
            >
              {quoteStyles.map((style) => (
                <option key={style.value} value={style.value}>{style.label}</option>
              ))}
            </select>

            <div className={`quote-card-preview ${quoteStyle}`}>
              <span className="quote-card-brand">DEAR DAYS ♡</span>
              <p>{quoteText || 'Your beautiful words will appear here...'}</p>
              {quoteType === 'quote' && quoteAuthor && <span className="quote-card-author">— {quoteAuthor}</span>}
              <span className="quote-card-footer">a little thought to keep ♡</span>
            </div>

            <button type="submit" className="save-button" disabled={isSavingQuote}>
              {isSavingQuote ? 'Saving...' : editingQuoteId ? 'Update Entry ♡' : 'Save to My Collection ♡'}
            </button>

            {editingQuoteId && (
              <button type="button" className="cancel-button" onClick={resetQuoteForm}>
                Cancel Editing
              </button>
            )}
          </form>

          <div className="quotes-list-heading">
            <h2>My Saved Words</h2>
            <p>These entries are private to your account unless you choose to share them.</p>
          </div>

          {quotes.length === 0 ? (
            <div className="memory-highlight quote-empty">
              <span className="memory-emoji">💌</span>
              <div>
                <h3>Your collection is waiting</h3>
                <p>Save your first thought or favourite quote above.</p>
              </div>
            </div>
          ) : (
            <div className="saved-grid quote-saved-grid">
              {quotes.map((item) => (
                <article className={`quote-saved-card ${item.style || 'blush'}`} key={item.id}>
                  <span className="quote-type-label">
                    {item.type === 'quote' ? '💬 Favourite quote' : '✍️ My thought'}
                  </span>
                  <p className="quote-saved-text">{item.text}</p>
                  {item.type === 'quote' && item.author && <p className="quote-saved-author">— {item.author}</p>}
                  <div className="quote-card-actions">
                    <button type="button" className="edit-button" onClick={() => handleEditQuote(item)}>✎ Edit</button>
                    <button type="button" className="share-button" onClick={() => handleShareQuote(item)}>↗ Share card</button>
                    <button type="button" className="delete-button" onClick={() => handleDeleteQuote(item.id)}>🗑 Delete</button>
                  </div>
                </article>
              ))}
            </div>
          )}

          <div className="family-note">
            <span>👨‍👩‍👧‍👦</span>
            <div>
              <h3>Family sharing is coming next</h3>
              <p>Your saved words are private for now. We'll connect Dad, Mom and your brother through their own Dear Days accounts before enabling the private Family Space.</p>
            </div>
          </div>
        </section>

        <FamilyOnThisDay user={user} />

        {/* Family Invitation Section */}
        <FamilyInvite user={user} />
<FamilyMemories user={user} />
<FamilyCalendar user={user} />

        {/* Journal Features */}
        <section className="journal-section" id="journal">

          <div className="section-heading">
            <div>
              <p className="eyebrow">
                YOUR PERSONAL SPACE
              </p>

              <h2>A page for every feeling.</h2>
            </div>

            <span className="heading-decoration">♡</span>
          </div>

          <div className="feature-grid" id="memories">

            <article className="feature-card pink-card">
              <span className="feature-icon">📖</span>
              <h3>My Journal</h3>
              <p>Write your thoughts, feelings and little stories.</p>
              <a href="#journal">Open journal →</a>
            </article>

            <article className="feature-card yellow-card">
              <span className="feature-icon">📸</span>
              <h3>Photo Memories</h3>
              <p>Keep the moments you never want to forget.</p>
              <a href="#write-memory">Add photos →</a>
            </article>

            <article className="feature-card purple-card">
              <span className="feature-icon">🌙</span>
              <h3>Dreams & Goals</h3>
              <p>Collect your dreams and celebrate your progress.</p>
              <a href="#about">Explore dreams →</a>
            </article>

          </div>
        </section>

        {/* Quote Section */}
        <section className="quote-section" id="about">
          <span>✧ A LITTLE REMINDER ✧</span>

          <h2>
            One day, these ordinary moments<br />
            will become your favourite memories.
          </h2>

          <p>
            Make space for your story. You deserve to remember it.
          </p>
        </section>

      </main>

      {/* Footer */}
      <footer>
        <a className="brand" href="#">
          Dear Days <span>♡</span>
        </a>

        <p>Made with love, for all the little moments. ✿</p>
      </footer>

    </div>
  )
}

export default App


