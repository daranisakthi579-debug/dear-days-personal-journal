
import { useEffect, useState } from 'react'
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  where
} from 'firebase/firestore'

import { db } from './firebase'
import './FamilyCalendar.css'

const eventTypes = [
  'Birthday',
  'Anniversary',
  'Festival',
  'Family Celebration',
  'Special Day',
  'Other'
]

const getLocalDate = () => {
  const today = new Date()
  const year = today.getFullYear()
  const month = String(today.getMonth() + 1).padStart(2, '0')
  const day = String(today.getDate()).padStart(2, '0')

  return `${year}-${month}-${day}`
}

function FamilyCalendar({ user }) {
  const [familyId, setFamilyId] = useState(null)
  const [events, setEvents] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const [currentMonth, setCurrentMonth] = useState(() => {
    const today = new Date()
    return new Date(today.getFullYear(), today.getMonth(), 1)
  })

  const [selectedDate, setSelectedDate] = useState(getLocalDate())
  const [title, setTitle] = useState('')
  const [eventDate, setEventDate] = useState(getLocalDate())
  const [eventType, setEventType] = useState('Birthday')
  const [description, setDescription] = useState('')

  // Find the family this user belongs to.
  useEffect(() => {
    if (!user) {
      setFamilyId(null)
      setEvents([])
      setLoading(false)
      return
    }

    let cancelled = false

    const findFamily = async () => {
      try {
        setLoading(true)
        setError('')

        const invitesQuery = query(
          collection(db, 'familyInvites'),
          where('acceptedBy', '==', user.uid)
        )

        const invitesSnapshot = await getDocs(invitesQuery)

        let foundFamilyId = null

        if (!invitesSnapshot.empty) {
          foundFamilyId = invitesSnapshot.docs[0].data().familyId
        } else {
          const familySnapshot = await getDoc(
            doc(db, 'families', user.uid)
          )

          if (familySnapshot.exists()) {
            foundFamilyId = user.uid
          }
        }

        if (!cancelled) {
          setFamilyId(foundFamilyId)
          if (!foundFamilyId) setLoading(false)
        }
      } catch (findError) {
        console.error('Family lookup error:', findError)

        if (!cancelled) {
          setError('Could not find your family space.')
          setLoading(false)
        }
      }
    }

    findFamily()

    return () => {
      cancelled = true
    }
  }, [user])

  // Listen to family events in real time.
  useEffect(() => {
    if (!familyId) return

    const eventsRef = collection(
      db,
      'families',
      familyId,
      'events'
    )

    const unsubscribe = onSnapshot(
      eventsRef,
      (snapshot) => {
        const savedEvents = snapshot.docs.map((item) => ({
          id: item.id,
          ...item.data()
        }))

        setEvents(savedEvents)
        setLoading(false)
        setError('')
      },
      (listenerError) => {
        console.error('Calendar listener error:', listenerError)
        setError('Could not load family events. Please check your Firestore rules.')
        setLoading(false)
      }
    )

    return () => unsubscribe()
  }, [familyId])

  const year = currentMonth.getFullYear()
  const month = currentMonth.getMonth()

  const monthName = currentMonth.toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric'
  })

  const firstDay = new Date(year, month, 1).getDay()
  const daysInMonth = new Date(year, month + 1, 0).getDate()

  const calendarCells = [
    ...Array(firstDay).fill(null),
    ...Array.from({ length: daysInMonth }, (_, index) => index + 1)
  ]

  while (calendarCells.length % 7 !== 0) {
    calendarCells.push(null)
  }

  const getEventsForDay = (day) => {
    const monthDay = `${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`

    return events
      .filter((event) => event.monthDay === monthDay)
      .sort((a, b) => (a.title || '').localeCompare(b.title || ''))
  }

  const selectedEvents = selectedDate
    ? events.filter((event) => {
        const [, selectedMonth, selectedDay] = selectedDate.split('-')
        return event.monthDay === `${selectedMonth}-${selectedDay}`
      })
    : []

  const changeMonth = (amount) => {
    setCurrentMonth(new Date(year, month + amount, 1))
    setSelectedDate('')
  }

  const handleAddEvent = async (e) => {
    e.preventDefault()

    if (!familyId || !user) return

    if (!title.trim() || !eventDate) {
      setError('Please enter an event name and date.')
      return
    }

    const [, eventMonth, eventDay] = eventDate.split('-')
    const monthDay = `${eventMonth}-${eventDay}`

    setSaving(true)
    setError('')

    try {
      await addDoc(
        collection(db, 'families', familyId, 'events'),
        {
          title: title.trim(),
          date: eventDate,
          monthDay,
          type: eventType,
          description: description.trim(),
          createdBy: user.uid,
          createdByEmail: user.email || '',
          createdAt: serverTimestamp()
        }
      )

      setTitle('')
      setDescription('')
      setEventType('Birthday')
      setSelectedDate(eventDate)

      const [savedYear, savedMonth] = eventDate.split('-').map(Number)
      setCurrentMonth(new Date(savedYear, savedMonth - 1, 1))
    } catch (saveError) {
      console.error('Error adding family event:', saveError)
      setError(saveError.message || 'Could not save this event.')
    } finally {
      setSaving(false)
    }
  }

  const handleDeleteEvent = async (eventId) => {
    if (!window.confirm('Delete this family calendar event?')) return

    try {
      await deleteDoc(
        doc(db, 'families', familyId, 'events', eventId)
      )
    } catch (deleteError) {
      console.error('Error deleting event:', deleteError)
      setError('Could not delete this event.')
    }
  }

  const eventEmoji = (type) => {
    const emojis = {
      Birthday: '🎂',
      Anniversary: '💍',
      Festival: '🪔',
      'Family Celebration': '🎉',
      'Special Day': '💗',
      Other: '🌷'
    }

    return emojis[type] || '🌷'
  }

  return (
    <section className="family-calendar-section" id="family-calendar">
      <div className="family-calendar-heading">
        <p className="eyebrow">OUR SPECIAL DATES ✨</p>
        <h2>Family Calendar ♡</h2>
        <p>
          Every birthday, celebration and special day deserves a place
          in our family story.
        </p>
      </div>

      {error && <p className="family-calendar-error">{error}</p>}

      {!loading && !familyId ? (
        <div className="family-calendar-empty">
          <span>💌</span>
          <h3>Your family space is waiting</h3>
          <p>Accept or create a family invitation to use the shared calendar.</p>
        </div>
      ) : (
        <>
          <div className="family-calendar-layout">
            <div className="calendar-panel">
              <div className="calendar-month-navigation">
                <button
                  type="button"
                  onClick={() => changeMonth(-1)}
                  aria-label="Previous month"
                >
                  ‹
                </button>

                <h3>{monthName}</h3>

                <button
                  type="button"
                  onClick={() => changeMonth(1)}
                  aria-label="Next month"
                >
                  ›
                </button>
              </div>

              <div className="calendar-grid">
                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => (
                  <div className="calendar-weekday" key={day}>
                    {day}
                  </div>
                ))}

                {calendarCells.map((day, index) => {
                  if (!day) {
                    return (
                      <div className="calendar-day calendar-day-empty" key={`empty-${index}`} />
                    )
                  }

                  const dayString = String(day).padStart(2, '0')
                  const monthString = String(month + 1).padStart(2, '0')
                  const dateString = `${year}-${monthString}-${dayString}`
                  const dayEvents = getEventsForDay(day)
                  const isSelected = selectedDate === dateString
                  const isToday = getLocalDate() === dateString

                  return (
                    <button
                      type="button"
                      key={dateString}
                      className={`calendar-day ${isSelected ? 'selected' : ''} ${isToday ? 'today' : ''}`}
                      onClick={() => setSelectedDate(dateString)}
                    >
                      <span>{day}</span>
                      {dayEvents.length > 0 && (
                        <span className="calendar-event-dots">
                          {dayEvents.slice(0, 3).map((event) => (
                            <i key={event.id}>{eventEmoji(event.type)}</i>
                          ))}
                          {dayEvents.length > 3 && (
                            <small>+{dayEvents.length - 3}</small>
                          )}
                        </span>
                      )}
                    </button>
                  )
                })}
              </div>

              <div className="calendar-legend">
                <span>🎂 Birthday</span>
                <span>💍 Anniversary</span>
                <span>🎉 Celebration</span>
              </div>
            </div>

            <div className="calendar-events-panel">
              <h3>
                {selectedDate
                  ? new Date(`${selectedDate}T12:00:00`).toLocaleDateString('en-US', {
                      day: 'numeric',
                      month: 'long',
                      year: 'numeric'
                    })
                  : 'Choose a date'}
              </h3>

              {!selectedDate ? (
                <p className="calendar-no-events">
                  Select a date on the calendar to see its events.
                </p>
              ) : selectedEvents.length > 0 ? (
                <div className="calendar-event-list">
                  {selectedEvents.map((event) => (
                    <article className="calendar-event-card" key={event.id}>
                      <span className="calendar-event-emoji">
                        {eventEmoji(event.type)}
                      </span>

                      <div>
                        <h4>{event.title}</h4>
                        <p>{event.type}</p>
                        {event.description && <p>{event.description}</p>}
                        <small>Repeats every year</small>
                      </div>

                      <button
                        type="button"
                        className="calendar-delete-button"
                        onClick={() => handleDeleteEvent(event.id)}
                        aria-label={`Delete ${event.title}`}
                      >
                        ×
                      </button>
                    </article>
                  ))}
                </div>
              ) : (
                <p className="calendar-no-events">
                  No events on this date yet. Add a special day below! 🌷
                </p>
              )}
            </div>
          </div>

          <div className="calendar-add-panel">
            <div>
              <p className="eyebrow">SAVE A SPECIAL DATE</p>
              <h3>Add a Family Event ✎</h3>
              <p>These events repeat on the same date every year.</p>
            </div>

            <form className="calendar-event-form" onSubmit={handleAddEvent}>
              <label htmlFor="familyEventTitle">Event name</label>
              <input
                id="familyEventTitle"
                type="text"
                placeholder="Example: Mom's Birthday"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={100}
                required
              />

              <label htmlFor="familyEventDate">Date</label>
              <input
                id="familyEventDate"
                type="date"
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                required
              />

              <label htmlFor="familyEventType">Event type</label>
              <select
                id="familyEventType"
                value={eventType}
                onChange={(e) => setEventType(e.target.value)}
              >
                {eventTypes.map((type) => (
                  <option key={type} value={type}>{type}</option>
                ))}
              </select>

              <label htmlFor="familyEventDescription">A little note (optional)</label>
              <textarea
                id="familyEventDescription"
                rows="3"
                placeholder="Add a little detail about this special day..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={300}
              />

              <button type="submit" disabled={saving}>
                {saving ? 'Saving event...' : 'Save Family Event ♡'}
              </button>
            </form>
          </div>
        </>
      )}
    </section>
  )
}

export default FamilyCalendar
