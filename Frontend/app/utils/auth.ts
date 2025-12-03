// utils/auth.ts
export function getAccessToken() {
  return localStorage.getItem('access')
}

export function logout() {
  localStorage.removeItem('access')
  localStorage.removeItem('refresh')
}
