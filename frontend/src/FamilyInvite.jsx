import { useState, useEffect } from 'react'
import { doc, getDoc, serverTimestamp, setDoc, writeBatch } from 'firebase/firestore'
import { db } from './firebase'
import './FamilyInvite.css'

function FamilyInvite({ user }) {
  const [brotherEmail, setBrotherEmail] = useState('')
  const [inviteCode, setInviteCode] = useState('')
  const [joinCode, setJoinCode] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)


  const createFamilyIfNeeded = async () => {
    await setDoc(doc(db, 'families', user.uid), {
      ownerUid: user.uid, name: 'Our Family', createdAt: serverTimestamp()
    }, { merge: true })
    const ownerRef = doc(db, 'families', user.uid, 'members', user.uid)
    const ownerSnapshot = await getDoc(ownerRef)
    if (!ownerSnapshot.exists()) {
      await setDoc(ownerRef, { uid: user.uid, email: user.email || '', role: 'owner', joinedAt: serverTimestamp() })
    }
  }

  const createInvitation = async (event) => {
    event.preventDefault(); setError(''); setMessage(''); setInviteCode('')
    const email = brotherEmail.trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return setError('Please enter a valid email address.')
    if (email === (user.email || '').toLowerCase()) return setError('Please enter your brother’s email, not your own.')
    setBusy(true)
    try {
      await createFamilyIfNeeded()
      const bytes = new Uint8Array(8); window.crypto.getRandomValues(bytes)
      const code = Array.from(bytes).map((value) => value.toString(16).padStart(2, '0')).join('').toUpperCase()
      await setDoc(doc(db, 'familyInvites', code), {
        familyId: user.uid, email, invitedBy: user.uid, status: 'pending', createdAt: serverTimestamp()
      })
      setInviteCode(code); setMessage('Invitation created! Copy the code and send it to your brother.'); setBrotherEmail('')
    } catch (err) { console.error(err); setError(err.message || 'Could not create the invitation.') }
    finally { setBusy(false) }
  }

  const acceptInvitation = async (event) => {
    event.preventDefault(); setError(''); setMessage('')
    const code = joinCode.trim().toUpperCase()
    if (!code) return setError('Enter the invitation code first.')
    if (!user.email) return setError('Your account needs an email address to accept an invitation.')
    setBusy(true)
    try {
      const inviteRef = doc(db, 'familyInvites', code)
      const inviteSnapshot = await getDoc(inviteRef)
      if (!inviteSnapshot.exists()) throw new Error('This invitation code is not valid.')
      const invitation = inviteSnapshot.data()
      if (invitation.status !== 'pending') throw new Error('This invitation has already been used.')
      if (invitation.email !== user.email.toLowerCase()) throw new Error('Sign in with the email address this invitation was sent to.')
      if (invitation.invitedBy === user.uid) throw new Error('You cannot accept your own invitation.')
      const batch = writeBatch(db)
      batch.update(inviteRef, { status: 'accepted', acceptedBy: user.uid, acceptedAt: serverTimestamp() })
      batch.set(doc(db, 'families', invitation.familyId, 'members', user.uid), {
        uid: user.uid, email: user.email, role: 'member', inviteId: code, joinedAt: serverTimestamp()
      })
      await batch.commit()
      setMessage('You joined the family space successfully! ♡'); setJoinCode('')
    } catch (err) { console.error(err); setError(err.message || 'Could not accept this invitation.') }
    finally { setBusy(false) }
  }

  const copyInviteCode = async () => {
    try { await navigator.clipboard.writeText(inviteCode); setMessage('Invitation code copied! Send it to your brother.') }
    catch { setMessage(`Copy this code and send it to your brother: ${inviteCode}`) }
  }

  return (
    <section className="family-invite-section" id="family">
      <div className="family-invite-heading">
        <p className="eyebrow">LITTLE MOMENTS, TOGETHER ♡</p>
        <h2>Our Family Space</h2>
        <p>Invite your brother to create and share family memories. Your personal journal remains private.</p>
      </div>
      {error && <p className="family-message family-error">{error}</p>}
      {message && <p className="family-message family-success">{message}</p>}
      <div className="family-invite-grid">
        <form className="family-invite-card" onSubmit={createInvitation}>
          <span className="family-card-icon">✉️</span><h3>Invite your brother</h3>
          <p>Enter the email address he will use for his Dear Days account.</p>
          <label htmlFor="brotherEmail">Brother's email address</label>
          <input id="brotherEmail" type="email" value={brotherEmail} onChange={(e) => setBrotherEmail(e.target.value)} placeholder="brother@example.com" required />
          <button type="submit" className="save-button" disabled={busy}>{busy ? 'Creating invitation...' : 'Create Invitation ♡'}</button>
          {inviteCode && <div className="family-code-box"><span>Your invitation code</span><strong>{inviteCode}</strong><button type="button" className="secondary-button" onClick={copyInviteCode}>Copy invitation code</button></div>}
        </form>
        <form className="family-invite-card" onSubmit={acceptInvitation}>
          <span className="family-card-icon">💌</span><h3>Join a family space</h3>
          <p>After creating an account and signing in, enter the invitation code here.</p>
          <label htmlFor="joinCode">Invitation code</label>
          <input id="joinCode" type="text" value={joinCode} onChange={(e) => setJoinCode(e.target.value.toUpperCase())} placeholder="Paste invitation code" autoComplete="off" required />
          <button type="submit" className="save-button" disabled={busy}>{busy ? 'Joining...' : 'Accept Invitation ♡'}</button>
        </form>
      </div>
    </section>
  )
}

export default FamilyInvite

