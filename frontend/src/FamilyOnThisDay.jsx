
import { useEffect, useState } from 'react'
import {
  collection,
  getDoc,
  getDocs,
  doc,
  onSnapshot,
  orderBy,
  query,
  where
} from 'firebase/firestore'

import { db } from './firebase'
import './FamilyOnThisDay.css'

function FamilyOnThisDay({ user }) {
  const [memories, setMemories] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!user) {
      setMemories([])
      setLoading(false)
      return
    }

    let unsubscribeMemories = null
    let cancelled = false

    const loadFamilyMemories = async () => {
      try {
        setLoading(true)
        setError('')

        // Find the family ID for this user.
        const invitesQuery = query(
          collection(db, 'familyInvites'),
          where('acceptedBy', '==', user.uid)
        )

        const invitesSnapshot = await getDocs(invitesQuery)

        let familyId = null

        if (!invitesSnapshot.empty) {
          familyId = invitesSnapshot.docs[0].data().familyId
        } else {
          // If the user is the family owner, their UID is the family ID.
          const familyDoc = await getDoc(
            doc(db, 'families', user.uid)
          )

          if (familyDoc.exists()) {
            familyId = user.uid
          }
        }

        if (cancelled) return

        if (!familyId) {
          setMemories([])
          setLoading(false)
          return
        }

        // Listen to shared family memories in real time.
        const memoriesQuery = query(
          collection(db, 'families', familyId, 'sharedMemories'),
          orderBy('date', 'desc')
        )

        unsubscribeMemories = onSnapshot(
          memoriesQuery,
          (snapshot) => {
            const savedMemories = snapshot.docs.map((item) => ({
              id: item.id,
              ...item.data()
            }))

            setMemories(savedMemories)
            setLoading(false)
            setError('')
          },
          (listenerError) => {
            console.error('Family On This Day error:', listenerError)
            setError('Could not load family memories.')
            setLoading(false)
          }
        )
      } catch (loadError) {
        console.error('Error finding family memories:', loadError)

        if (!cancelled) {
          setError('Could not load your family memories. Please try again.')
          setLoading(false)
        }
      }
    }

    loadFamilyMemories()

    return () => {
      cancelled = true

      if (unsubscribeMemories) {
        unsubscribeMemories()
      }
    }
  }, [user])

  const today = new Date()
  const todayMonth = String(today.getMonth() + 1).padStart(2, '0')
  const todayDay = String(today.getDate()).padStart(2, '0')
  const currentYear = today.getFullYear()

  const pastFamilyMemories = memories.filter((memory) => {
    if (!memory.date) return false

    const [year, month, day] = memory.date.split('-')

    return (
      month === todayMonth &&
      day === todayDay &&
      Number(year) < currentYear
    )
  })

  return (
    <section className="family-on-this-day" id="family-on-this-day">
      <div className="family-on-this-day-heading">
        <p className="eyebrow">OUR SHARED MEMORIES ✨</p>

        <h2>Family On This Day ♡</h2>

        <p>
          Little moments from our family's past, remembered together.
        </p>
      </div>

      {loading ? (
        <p className="family-day-message">Loading family memories...</p>
      ) : error ? (
        <p className="family-day-error">{error}</p>
      ) : pastFamilyMemories.length > 0 ? (
        <div className="family-day-grid">
          {pastFamilyMemories.map((memory) => {
            const memoryYear = Number(memory.date.split('-')[0])
            const yearsAgo = currentYear - memoryYear

            return (
              <article className="family-day-card" key={memory.id}>
                <span className="family-day-years">
                  🌷 {yearsAgo} {yearsAgo === 1 ? 'year' : 'years'} ago
                </span>

                {memory.imageUrl && (
                  <img
                    src={memory.imageUrl}
                    alt={memory.title || 'Family memory'}
                    className="family-day-photo"
                  />
                )}

                <div className="family-day-card-content">
                  <p className="family-day-date">{memory.date}</p>

                  <h3>{memory.title || 'A Family Memory'}</h3>

                  {memory.occasion && (
                    <span className="family-day-occasion">
                      ✨ {memory.occasion}
                    </span>
                  )}

                  {memory.description && (
                    <p className="family-day-story">
                      {memory.description}
                    </p>
                  )}

                  {memory.mood && (
                    <span className="family-day-mood">
                      💗 {memory.mood}
                    </span>
                  )}

                  {memory.createdByEmail && (
                    <p className="family-day-author">
                      Added by {memory.createdByEmail}
                    </p>
                  )}
                </div>
              </article>
            )
          })}
        </div>
      ) : (
        <div className="family-day-empty">
          <span>💌</span>
          <div>
            <h3>No family memories from this date yet!</h3>
            <p>
              As the years pass, your shared moments will appear here
              on their special day.
            </p>
          </div>
        </div>
      )}
    </section>
  )
}

export default FamilyOnThisDay
