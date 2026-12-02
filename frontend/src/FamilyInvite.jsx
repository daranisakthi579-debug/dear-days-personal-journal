
import { useState, useEffect } from 'react'
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  where,
  serverTimestamp,
  setDoc,
  writeBatch
} from 'firebase/firestore'

import { db } from './firebase'
import './FamilyInvite.css'

function FamilyInvite({ user }) {
  const [brotherEmail, setBrotherEmail] = useState('')
  const [inviteCode, setInviteCode] = useState('')
  const [joinCode, setJoinCode] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [members, setMembers] = useState([])
  const [membersLoading, setMembersLoading] = useState(true)

  // Find the family using the accepted invitation.
  useEffect(() => {
    if (!user?.uid) {
      setMembers([])
      setMembersLoading(false)
      return
    }

    let unsubscribeMembers = null
    let cancelled = false

    setMembers([])
    setMembersLoading(true)
    setError('')

    const listenToMembers = (familyId) => {
      if (cancelled) return

      if (unsubscribeMembers) {
        unsubscribeMembers()
      }

      const membersRef = collection(
        db,
        'families',
        familyId,
        'members'
      )

      unsubscribeMembers = onSnapshot(
        membersRef,
        (snapshot) => {
          const familyMembers = snapshot.docs.map((memberDoc) => ({
            id: memberDoc.id,
            ...memberDoc.data()
          }))

          familyMembers.sort((a, b) => {
            if (a.role === 'owner') return -1
            if (b.role === 'owner') return 1

            return (a.email || '').localeCompare(b.email || '')
          })

          setMembers(familyMembers)
          setMembersLoading(false)
          setError('')
        },
        (err) => {
          console.error('Family members listener error:', err)
          setError(
            'Unable to load family members. Please check your Firestore permissions.'
          )
          setMembersLoading(false)
        }
      )
    }

    // First, look for an invitation accepted by this account.
    const invitationsQuery = query(
      collection(db, 'familyInvites'),
      where('acceptedBy', '==', user.uid)
    )

    const unsubscribeInvitations = onSnapshot(
      invitationsQuery,
      async (snapshot) => {
        if (cancelled) return

        if (!snapshot.empty) {
          const invitation = snapshot.docs[0].data()

          if (invitation.familyId) {
            listenToMembers(invitation.familyId)
          } else {
            setError('Your invitation does not contain a family ID.')
            setMembersLoading(false)
          }

          return
        }

        // If there is no accepted invitation, check whether this user is the owner.
        try {
          const familyRef = doc(db, 'families', user.uid)
          const familySnapshot = await getDoc(familyRef)

          if (cancelled) return

          if (
            familySnapshot.exists() &&
            familySnapshot.data().ownerUid === user.uid
          ) {
            listenToMembers(user.uid)
          } else {
            setMembers([])
            setMembersLoading(false)
          }
        } catch (err) {
          if (cancelled) return

          console.error('Owner family lookup:', err)
          setMembers([])
          setMembersLoading(false)
        }
      },
      (err) => {
        if (cancelled) return

        console.error('Accepted invitation lookup error:', err)
        setError(
          'Could not find your family invitation. Please check the familyInvites Firestore read rule.'
        )
        setMembersLoading(false)
      }
    )

    return () => {
      cancelled = true

      if (unsubscribeMembers) {
        unsubscribeMembers()
      }

      unsubscribeInvitations()
    }
  }, [user?.uid])

  // Create the owner's family document if it does not exist.
  const createFamilyIfNeeded = async () => {
    await setDoc(
      doc(db, 'families', user.uid),
      {
        ownerUid: user.uid,
        name: 'Our Family',
        createdAt: serverTimestamp()
      },
      { merge: true }
    )

    const ownerRef = doc(
      db,
      'families',
      user.uid,
      'members',
      user.uid
    )

    const ownerSnapshot = await getDoc(ownerRef)

    if (!ownerSnapshot.exists()) {
      await setDoc(ownerRef, {
        uid: user.uid,
        email: user.email || '',
        role: 'owner',
        joinedAt: serverTimestamp()
      })
    }
  }

  // Create a family invitation.
  const createInvitation = async (event) => {
    event.preventDefault()

    setError('')
    setMessage('')
    setInviteCode('')

    const email = brotherEmail.trim().toLowerCase()

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError('Please enter a valid email address.')
      return
    }

    if (email === (user.email || '').trim().toLowerCase()) {
      setError('Please enter your brother’s email, not your own.')
      return
    }

    setBusy(true)

    try {
      await createFamilyIfNeeded()

      const bytes = new Uint8Array(8)
      window.crypto.getRandomValues(bytes)

      const code = Array.from(bytes)
        .map((value) => value.toString(16).padStart(2, '0'))
        .join('')
        .toUpperCase()

      await setDoc(doc(db, 'familyInvites', code), {
        familyId: user.uid,
        email,
        invitedBy: user.uid,
        status: 'pending',
        createdAt: serverTimestamp()
      })

      setInviteCode(code)
      setMessage(
        'Invitation created! Copy the code and send it to your brother.'
      )
      setBrotherEmail('')
    } catch (err) {
      console.error('Invitation creation failed:', err)
      setError(err.message || 'Could not create the invitation.')
    } finally {
      setBusy(false)
    }
  }

  // Accept a family invitation.
  const acceptInvitation = async (event) => {
    event.preventDefault()

    setError('')
    setMessage('')

    const code = joinCode.trim().toUpperCase()

    if (!code) {
      setError('Enter the invitation code first.')
      return
    }

    if (!user.email) {
      setError('Your account needs an email address to accept an invitation.')
      return
    }

    setBusy(true)

    try {
      const inviteRef = doc(db, 'familyInvites', code)
      const inviteSnapshot = await getDoc(inviteRef)

      if (!inviteSnapshot.exists()) {
        throw new Error('This invitation code is not valid.')
      }

      const invitation = inviteSnapshot.data()

      if (invitation.status !== 'pending') {
        throw new Error('This invitation has already been used.')
      }

      if (
        (invitation.email || '').trim().toLowerCase() !==
        user.email.trim().toLowerCase()
      ) {
        throw new Error(
          'Sign in with the email address this invitation was sent to.'
        )
      }

      if (invitation.invitedBy === user.uid) {
        throw new Error('You cannot accept your own invitation.')
      }

      const batch = writeBatch(db)

      batch.update(inviteRef, {
        status: 'accepted',
        acceptedBy: user.uid,
        acceptedAt: serverTimestamp()
      })

      batch.set(
        doc(db, 'families', invitation.familyId, 'members', user.uid),
        {
          uid: user.uid,
          email: user.email,
          role: 'member',
          inviteId: code,
          joinedAt: serverTimestamp()
        }
      )

      await batch.commit()

      setMessage('You joined the family space successfully! ♡')
      setJoinCode('')
    } catch (err) {
      console.error('Invitation acceptance failed:', err)
      setError(err.message || 'Could not accept this invitation.')
    } finally {
      setBusy(false)
    }
  }

  // Copy invitation code.
  const copyInviteCode = async () => {
    try {
      await navigator.clipboard.writeText(inviteCode)
      setMessage('Invitation code copied! Send it to your brother.')
    } catch {
      setMessage(
        `Copy this code and send it to your brother: ${inviteCode}`
      )
    }
  }

  return (
    <section className="family-invite-section" id="family">
      <div className="family-invite-heading">
        <p className="eyebrow">LITTLE MOMENTS, TOGETHER ♡</p>
        <h2>Our Family Space</h2>
        <p>
          Invite your brother to create and share family memories.
          Your personal journal remains private.
        </p>
      </div>

      {error && (
        <p className="family-message family-error">{error}</p>
      )}

      {message && (
        <p className="family-message family-success">{message}</p>
      )}

      <div className="family-invite-grid">
        <form className="family-invite-card" onSubmit={createInvitation}>
          <span className="family-card-icon">✉️</span>
          <h3>Invite your brother</h3>
          <p>
            Enter the email address he will use for his Dear Days account.
          </p>

          <label htmlFor="brotherEmail">Brother's email address</label>

          <input
            id="brotherEmail"
            type="email"
            value={brotherEmail}
            onChange={(event) => setBrotherEmail(event.target.value)}
            placeholder="brother@example.com"
            required
          />

          <button type="submit" className="save-button" disabled={busy}>
            {busy ? 'Creating invitation...' : 'Create Invitation ♡'}
          </button>

          {inviteCode && (
            <div className="family-code-box">
              <span>Your invitation code</span>
              <strong>{inviteCode}</strong>

              <button
                type="button"
                className="secondary-button"
                onClick={copyInviteCode}
              >
                Copy invitation code
              </button>
            </div>
          )}
        </form>

        <form className="family-invite-card" onSubmit={acceptInvitation}>
          <span className="family-card-icon">💌</span>
          <h3>Join a family space</h3>
          <p>
            After creating an account and signing in, enter the invitation
            code here.
          </p>

          <label htmlFor="joinCode">Invitation code</label>

          <input
            id="joinCode"
            type="text"
            value={joinCode}
            onChange={(event) =>
              setJoinCode(event.target.value.toUpperCase())
            }
            placeholder="Paste invitation code"
            autoComplete="off"
            required
          />

          <button type="submit" className="save-button" disabled={busy}>
            {busy ? 'Joining...' : 'Accept Invitation ♡'}
          </button>
        </form>
      </div>

      <div className="family-members-card">
        <h3>Family Members ♡</h3>

        {membersLoading ? (
          <p>Loading family members...</p>
        ) : members.length === 0 ? (
          <p>
            No family members are showing yet. Once someone accepts your
            invitation, they will appear here.
          </p>
        ) : (
          <ul className="family-members-list">
            {members.map((member) => (
              <li key={member.id}>
                <span className="family-member-avatar">♡</span>

                <span className="family-member-details">
                  <strong>{member.email || 'Family member'}</strong>
                  <small>
                    {member.role === 'owner'
                      ? 'Family owner'
                      : 'Family member'}
                  </small>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}

export default FamilyInvite
