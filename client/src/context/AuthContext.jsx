import { useCallback, useEffect, useMemo, useState } from 'react'
import { getCurrentUser, login as loginRequest, register as registerRequest } from '../services/authService'
import { AuthContext } from './authContext'

const TOKEN_KEY = 'apiwatch-token'

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(() => Boolean(sessionStorage.getItem(TOKEN_KEY)))

  const logout = useCallback(() => {
    sessionStorage.removeItem(TOKEN_KEY)
    setUser(null)
    setLoading(false)
  }, [])

  useEffect(() => {
    const handleUnauthorized = () => {
      setUser(null)
      setLoading(false)
    }
    window.addEventListener('apiwatch:unauthorized', handleUnauthorized)

    if (!sessionStorage.getItem(TOKEN_KEY)) {
      return () => window.removeEventListener('apiwatch:unauthorized', handleUnauthorized)
    }

    getCurrentUser()
      .then(setUser)
      .catch(() => {
        sessionStorage.removeItem(TOKEN_KEY)
        setUser(null)
      })
      .finally(() => setLoading(false))

    return () => window.removeEventListener('apiwatch:unauthorized', handleUnauthorized)
  }, [])

  const login = useCallback(async (credentials) => {
    const result = await loginRequest(credentials)
    sessionStorage.setItem(TOKEN_KEY, result.token)
    setUser(result.user)
    return result.user
  }, [])

  const register = useCallback(async (details) => {
    const result = await registerRequest(details)
    sessionStorage.setItem(TOKEN_KEY, result.token)
    setUser(result.user)
    return result.user
  }, [])

  const value = useMemo(
    () => ({ user, loading, login, register, logout }),
    [user, loading, login, register, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
