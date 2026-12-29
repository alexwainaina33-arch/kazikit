/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useState, useEffect } from 'react'
import { pb } from '../api/pocketbase'
import { normalizeEmail, validateEmail, validateSignupInput } from '../lib/auth-validation.js'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(pb.authStore.model)
  const [loading, setLoading] = useState(false)
  const [sessionLoading, setSessionLoading] = useState(Boolean(pb.authStore.token))

  useEffect(() => {
    let active = true
    const unsubscribe = pb.authStore.onChange((_token, model) => {
      if (active) setUser(model)
    })

    async function restoreSession() {
      const existingToken = pb.authStore.token
      if (!existingToken) {
        if (active) setSessionLoading(false)
        return
      }
      try {
        const result = await pb.collection('kk_users').authRefresh()
        if (active) setUser(result.record)
      } catch {
        if (pb.authStore.token === existingToken) pb.authStore.clear()
      } finally {
        if (active) setSessionLoading(false)
      }
    }

    restoreSession()
    return () => {
      active = false
      unsubscribe()
    }
  }, [])

  async function signup(email, password, name, phone) {
    const validationError = validateSignupInput({ email, password, name, phone })
    if (validationError) throw new Error(validationError)
    const cleanEmail = normalizeEmail(email)
    const cleanName = String(name).trim()
    const cleanPhone = String(phone ?? '').trim()
    setLoading(true)
    try {
      await pb.collection('kk_users').create({
        email: cleanEmail,
        password,
        passwordConfirm: password,
        name: cleanName,
        phone: cleanPhone,
        emailVisibility: false,
        plan: 'free',
      })
      await pb.collection('kk_users').authWithPassword(cleanEmail, password)
    } finally {
      setLoading(false)
    }
  }

  async function login(email, password) {
    const validationError = validateEmail(email)
    if (validationError) throw new Error(validationError)
    if (!String(password ?? '')) throw new Error('Enter your password.')
    setLoading(true)
    try {
      await pb.collection('kk_users').authWithPassword(normalizeEmail(email), password)
    } finally {
      setLoading(false)
    }
  }

  async function requestPasswordReset(email) {
    const validationError = validateEmail(email)
    if (validationError) throw new Error(validationError)
    setLoading(true)
    try {
      await pb.collection('kk_users').requestPasswordReset(normalizeEmail(email))
    } finally {
      setLoading(false)
    }
  }

  function logout() {
    pb.authStore.clear()
  }

  return (
    <AuthContext.Provider value={{ user, login, signup, logout, requestPasswordReset, loading, sessionLoading }}>
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => useContext(AuthContext)
