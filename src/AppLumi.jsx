import { useEffect, useMemo, useState } from 'react'

// Local development keeps this empty so Vite can proxy /api to Spring Boot.
// Netlify receives the public Spring Boot URL through VITE_API_BASE_URL.
const API = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '')
const publicPagePaths = {
  home: '/',
  shop: '/shop',
  login: '/login',
  register: '/register',
  cart: '/bag',
  checkout: '/checkout',
  orders: '/orders',
  admin: '/admin',
  about: '/about',
  contact: '/contact',
  shipping: '/policies/shipping',
  returns: '/policies/returns',
  payment: '/policies/payment',
  privacy: '/policies/privacy',
  terms: '/terms',
  help: '/help/how-to-shop',
}
const publicPageFromPath = () => Object.entries(publicPagePaths).find(([, path]) => path === window.location.pathname)?.[0] || 'home'
const productImage = (product, category) => {
  if (product.image && product.image !== 'default.png' && !product.image.startsWith('illustration/')) {
    return `${API}/api/public/images/${encodeURIComponent(product.image)}`
  }
  const firstUploadedImage = product.images?.[0]?.fileName
  if (firstUploadedImage) {
    return `${API}/api/public/images/${encodeURIComponent(firstUploadedImage)}`
  }
  return null
}
const productGallery = (product, category) => {
  const main = productImage(product, category)
  const uploaded = (product.images || []).map((image) => `${API}/api/public/images/${encodeURIComponent(image.fileName)}`)
  return [...new Set([main, ...uploaded].filter(Boolean))]
}

const money = (value) => `${Number(value || 0).toLocaleString('vi-VN')} ₫`
const parseBody = async (response) => { const text = await response.text(); if (!text) return null; try { return JSON.parse(text) } catch { return text } }
const dataResponse = (response) => response.ok || response.status === 302
const errorText = (body, fallback) => {
  const message = typeof body === 'string' ? body : body?.message || (body && typeof body === 'object' ? Object.values(body)[0] : fallback) || fallback
  if (/bad credentials/i.test(String(message))) return 'Email hoặc mật khẩu không đúng.'
  return message
}

export default function AppLumi() {
  const [page, setPage] = useState(publicPageFromPath)
  const [token, setToken] = useState(() => localStorage.getItem('jwtToken') || '')
  const [email, setEmail] = useState(() => localStorage.getItem('lumiUserEmail') || '')
  // Never trust a role left over from an earlier browser session. The current JWT
  // is checked against the backend before the Admin area becomes available.
  const [role, setRole] = useState('USER')
  const [login, setLogin] = useState({ email: '', password: '' })
  const [register, setRegister] = useState({ fullName: '', mobileNumber: '', email: '', password: '', confirmPassword: '', termsAccepted: false })
  const [cart, setCart] = useState([])
  const [cartId, setCartId] = useState(() => localStorage.getItem('lumiCartId') || '')
  const [orders, setOrders] = useState([])
  const [apiProducts, setApiProducts] = useState([])
  const [apiCategories, setApiCategories] = useState([])
  const [category, setCategory] = useState('All / Tất cả')
  const [search, setSearch] = useState('')
  const [product, setProduct] = useState(null)
  const [amount, setAmount] = useState(1)
  const [address, setAddress] = useState({ recipient: '', phone: '', shippingAddress: '', payment: 'CASH', note: '' })
  const [adminUsers, setAdminUsers] = useState([])
  const [adminOrders, setAdminOrders] = useState([])
  const [newProduct, setNewProduct] = useState({ categoryId: '1', productName: '', description: '', quantity: '10', price: '', discount: '0', imageFiles: [] })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const isAdmin = role === 'ADMIN'
  // The catalog is always supplied by the backend.  React stores only the
  // currently loaded API response, never a second hard-coded product list.
  const catalog = useMemo(() => apiProducts, [apiProducts])
  const categories = ['All / Tất cả', ...new Set(catalog.map((item) => item.category || 'Danh mục gốc'))]
  const allCategory = category === 'All / Tất cả'
  const shown = catalog.filter((item) => allCategory || (item.category || 'Danh mục gốc') === category).filter((item) => {
    const keyword = search.trim().toLocaleLowerCase('vi-VN')
    return !keyword || `${item.productName || ''} ${item.description || ''} ${item.category || ''}`.toLocaleLowerCase('vi-VN').includes(keyword)
  })
  const count = cart.reduce((sum, item) => sum + item.cartQuantity, 0)
  const subtotal = cart.reduce((sum, item) => sum + item.specialPrice * item.cartQuantity, 0)

  const navigate = (next) => {
    setError('')
    setPage(next)
    const path = publicPagePaths[next]
    if (path && window.location.pathname !== path) window.history.pushState({}, '', path)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  const clearSession = (message = '') => {
    localStorage.removeItem('jwtToken'); localStorage.removeItem('lumiUserEmail'); localStorage.removeItem('lumiUserRole'); localStorage.removeItem('lumiCartId')
    setCart([]); setCartId(''); setOrders([]); setAddress({ recipient: '', phone: '', shippingAddress: '', payment: 'CASH', note: '' }); setToken(''); setEmail(''); setRole('USER'); setProduct(null)
    setPage('login')
    if (window.location.pathname !== publicPagePaths.login) window.history.pushState({}, '', publicPagePaths.login)
    window.scrollTo({ top: 0, behavior: 'smooth' })
    if (message) setError(message)
  }
  const signOut = () => {
    localStorage.removeItem('jwtToken'); localStorage.removeItem('lumiUserEmail'); localStorage.removeItem('lumiUserRole'); localStorage.removeItem('lumiCartId')
    setCart([]); setCartId(''); setOrders([]); setAddress({ recipient: '', phone: '', shippingAddress: '', payment: 'CASH', note: '' }); setToken(''); setEmail(''); setRole('USER'); setProduct(null)
    navigate('home')
  }
  const go = (next) => {
    const customerOnly = ['cart', 'checkout', 'orders']
    if (next === 'admin' && !isAdmin) return navigate(token ? 'home' : 'login')
    if (isAdmin && customerOnly.includes(next)) return navigate('admin')
    if (!token && customerOnly.includes(next)) return navigate('login')
    navigate(next)
  }
  const authFetch = async (path, options = {}) => {
    const response = await fetch(`${API}${path}`, { ...options, headers: { ...(options.headers || {}), Authorization: `Bearer ${token}` } })
    if (response.status === 401) {
      clearSession('Phiên đăng nhập đã hết hạn hoặc không hợp lệ. Vui lòng đăng nhập lại.')
      throw new Error('SESSION_EXPIRED')
    }
    return response
  }
  const saveSession = (body, userEmail) => {
    const jwt = typeof body === 'string' ? body : body?.['jwt-token'] || body?.token || body?.jwtToken
    if (!jwt) throw new Error('API không trả JWT token.')
    localStorage.removeItem('lumiCart'); localStorage.removeItem('lumiOrders'); localStorage.removeItem('lumiCartId')
    localStorage.setItem('jwtToken', jwt); localStorage.setItem('lumiUserEmail', userEmail); setToken(jwt); setEmail(userEmail); setCart([]); setCartId(''); setOrders([]); setAddress({ recipient: '', phone: '', shippingAddress: '', payment: 'CASH', note: '' })
    return jwt
  }
  const detectRole = async (jwt = token) => {
    if (!jwt) return 'USER'
    try {
      const response = await fetch(`${API}/api/admin/users?pageSize=1`, { headers: { Authorization: `Bearer ${jwt}` } })
      if (response.status === 401) {
        clearSession('Phiên đăng nhập đã hết hạn hoặc không hợp lệ. Vui lòng đăng nhập lại.')
        return 'USER'
      }
      const nextRole = dataResponse(response) ? 'ADMIN' : 'USER'
      localStorage.setItem('lumiUserRole', nextRole); setRole(nextRole)
      return nextRole
    } catch {
      localStorage.setItem('lumiUserRole', 'USER'); setRole('USER')
      return 'USER'
    }
  }
  const normalizeCart = (body) => (body?.products || []).map((item) => {
    const catalogItem = apiProducts.find((product) => String(product.productId) === String(item.productId))
    return {
      ...catalogItem,
      ...item,
      category: catalogItem?.category || item.category,
      imageUrl: catalogItem?.imageUrl || productImage(item),
      cartQuantity: Number(body.itemQuantities?.[item.productId] || 1),
    }
  })
  const loadCart = async (jwt = token, userEmail = email, currentCartId = cartId) => {
    if (!jwt || !userEmail || !currentCartId) return setCart([])
    const response = await fetch(`${API}/api/public/users/${encodeURIComponent(userEmail)}/carts/${currentCartId}`, { headers: { Authorization: `Bearer ${jwt}` } })
    const body = await parseBody(response)
    if (response.status === 401) { clearSession('Phiên đăng nhập đã hết hạn hoặc không hợp lệ. Vui lòng đăng nhập lại.'); throw new Error('SESSION_EXPIRED') }
    if (!dataResponse(response)) throw new Error(errorText(body, 'Không thể tải giỏ hàng.'))
    setCart(normalizeCart(body))
    return body
  }
  const loadOrders = async (jwt = token, userEmail = email) => {
    if (!jwt || !userEmail) return setOrders([])
    const response = await fetch(`${API}/api/public/users/${encodeURIComponent(userEmail)}/orders`, { headers: { Authorization: `Bearer ${jwt}` } })
    const body = await parseBody(response)
    if (response.status === 401) { clearSession('Phiên đăng nhập đã hết hạn hoặc không hợp lệ. Vui lòng đăng nhập lại.'); throw new Error('SESSION_EXPIRED') }
    if (!dataResponse(response)) throw new Error(errorText(body, 'Không thể tải đơn hàng.'))
    setOrders(Array.isArray(body) ? body : [])
    return body
  }
  const hydrateCustomerSession = async (jwt = token, userEmail = email) => {
    const response = await fetch(`${API}/api/public/me`, { headers: { Authorization: `Bearer ${jwt}` } })
    const body = await parseBody(response)
    if (response.status === 401) { clearSession('Phiên đăng nhập đã hết hạn hoặc không hợp lệ. Vui lòng đăng nhập lại.'); throw new Error('SESSION_EXPIRED') }
    if (!response.ok || !body?.cartId) throw new Error(errorText(body, 'Không thể khởi tạo phiên mua sắm.'))
    const nextCartId = String(body.cartId)
    localStorage.setItem('lumiCartId', nextCartId); setCartId(nextCartId)
    await Promise.all([loadCart(jwt, userEmail, nextCartId), loadOrders(jwt, userEmail)])
    return body
  }
  useEffect(() => { detectRole() }, [])
  useEffect(() => {
    const handlePopState = () => setPage(publicPageFromPath())
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])
  useEffect(() => {
    const customerOnly = ['cart', 'checkout', 'orders']
    if (!token && [...customerOnly, 'admin'].includes(page)) clearSession()
    if (isAdmin && customerOnly.includes(page)) navigate('admin')
  }, [page, token, role])

  const submitLogin = async (event) => {
    event.preventDefault(); setError(''); setBusy(true)
    try { const response = await fetch(`${API}/api/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(login) }); const body = await parseBody(response); if (!response.ok) throw new Error(errorText(body, 'Không thể đăng nhập.')); const jwt = saveSession(body, login.email); localStorage.setItem('lumiUserRole', 'USER'); setRole('USER'); const nextRole = await detectRole(jwt); if (nextRole !== 'ADMIN') await hydrateCustomerSession(jwt, login.email); navigate(nextRole === 'ADMIN' ? 'admin' : 'shop') } catch (reason) { setError(reason.message === 'Failed to fetch' ? 'Không kết nối được backend. Hãy chạy Spring Boot tại cổng 8080 rồi thử lại.' : reason.message) } finally { setBusy(false) }
  }
  const submitRegister = async (event) => {
    event.preventDefault(); setError(''); setBusy(true)
    const nameParts = register.fullName.trim().split(/\s+/).filter(Boolean)
    try {
      if (nameParts.length < 2) throw new Error('Vui lòng nhập họ và tên.')
      if (!/^0\d{9}$/.test(register.mobileNumber)) throw new Error('Số điện thoại cần 10 chữ số và bắt đầu bằng 0.')
      if (register.password.length < 8 || !/[A-Za-z]/.test(register.password) || !/\d/.test(register.password)) throw new Error('Mật khẩu cần ít nhất 8 ký tự, gồm chữ và số.')
      if (register.password !== register.confirmPassword) throw new Error('Xác nhận mật khẩu chưa khớp.')
      if (!register.termsAccepted) throw new Error('Vui lòng đồng ý Điều khoản sử dụng và Chính sách bảo mật.')
      const user = { firstName: nameParts.at(-1), lastName: nameParts.slice(0, -1).join(' '), mobileNumber: register.mobileNumber, email: register.email, password: register.password }
      const response = await fetch(`${API}/api/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(user) }); const body = await parseBody(response); if (!response.ok) throw new Error(errorText(body, 'Không thể tạo tài khoản.')); const jwt = saveSession(body, register.email); localStorage.setItem('lumiUserRole', 'USER'); setRole('USER'); await hydrateCustomerSession(jwt, register.email); go('shop')
    } catch (reason) { setError(reason.message === 'Failed to fetch' ? 'Không thể kết nối máy chủ. Vui lòng thử lại sau.' : reason.message) } finally { setBusy(false) }
  }
  const loadApiProducts = async () => {
    if (!token) return go('login')
    setError(''); setBusy(true)
    try {
      const categoryResponse = await authFetch('/api/public/categories?pageSize=100')
      const categoryBody = await parseBody(categoryResponse)
      if (!dataResponse(categoryResponse)) throw new Error(errorText(categoryBody, 'Không tải được danh mục.'))
      const originalCategories = categoryBody?.content || []
      const results = await Promise.all(originalCategories.map(async (item) => {
        const response = await authFetch(`/api/public/categories/${item.categoryId}/products?pageSize=100`)
        const body = await parseBody(response)
        if (!dataResponse(response)) return []
        return (body?.content || []).map((product) => ({ ...product, imageUrl: productImage(product, item.categoryName), category: item.categoryName, badge: 'Sản phẩm từ hệ thống' }))
      }))
      setApiProducts(results.flat())
      setApiCategories(originalCategories)
      if (originalCategories.length) setNewProduct((current) => ({ ...current, categoryId: String(originalCategories[0].categoryId) }))
      setCategory('All / Tất cả')
    } catch (reason) { if (reason.message !== 'SESSION_EXPIRED') setError(reason.message) } finally { setBusy(false) }
  }
  useEffect(() => {
    if (!token) return
    loadApiProducts()
    hydrateCustomerSession().catch((reason) => { if (reason.message !== 'SESSION_EXPIRED') setError(reason.message) })
  }, [token])
  const add = async (item, quantity = 1) => {
    if (isAdmin) return
    if (!token) return go('login')
    if (!cartId) return setError('Giỏ hàng đang được khởi tạo. Vui lòng thử lại trong giây lát.')
    const old = cart.find((cartItem) => String(cartItem.productId) === String(item.productId))
    const finalQuantity = Math.min((old?.cartQuantity || 0) + quantity, item.quantity)
    if (finalQuantity < 1) return setError('Sản phẩm hiện đã hết hàng.')
    setError(''); setBusy(true)
    try {
      const response = await authFetch(`/api/public/carts/${cartId}/products/${item.productId}/quantity/${old ? finalQuantity : Math.min(quantity, item.quantity)}`, { method: old ? 'PUT' : 'POST' })
      const body = await parseBody(response)
      if (!response.ok) throw new Error(errorText(body, 'Không thể cập nhật giỏ hàng.'))
      setCart(normalizeCart(body))
    } catch (reason) { if (reason.message !== 'SESSION_EXPIRED') setError(reason.message) } finally { setBusy(false) }
  }
  const updateCart = async (id, quantity) => {
    const item = cart.find((cartItem) => String(cartItem.productId) === String(id)); if (!item || !cartId) return
    setError(''); setBusy(true)
    try {
      if (quantity <= 0) {
        const response = await authFetch(`/api/public/carts/${cartId}/product/${id}`, { method: 'DELETE' })
        const body = await parseBody(response)
        if (!response.ok) throw new Error(errorText(body, 'Không thể xóa sản phẩm khỏi giỏ hàng.'))
        await loadCart()
      } else {
        const response = await authFetch(`/api/public/carts/${cartId}/products/${id}/quantity/${Math.min(quantity, item.quantity)}`, { method: 'PUT' })
        const body = await parseBody(response)
        if (!response.ok) throw new Error(errorText(body, 'Không thể cập nhật giỏ hàng.'))
        setCart(normalizeCart(body))
      }
    } catch (reason) { if (reason.message !== 'SESSION_EXPIRED') setError(reason.message) } finally { setBusy(false) }
  }
  const openDetail = (item) => { if (isAdmin) return; setProduct(item); setAmount(1); go('detail') }
  const checkout = async (event) => {
    event.preventDefault(); setError('')
    if (address.recipient.trim().length < 2) return setError('Vui lòng nhập tên người nhận hợp lệ.')
    if (!/^0\d{9}$/.test(address.phone)) return setError('Số điện thoại cần 10 chữ số và bắt đầu bằng 0.')
    if (address.shippingAddress.trim().length < 10) return setError('Địa chỉ giao hàng cần ít nhất 10 ký tự.')
    if (!cartId) return setError('Giỏ hàng chưa sẵn sàng. Vui lòng tải lại trang.')
    setBusy(true)
    try {
      const response = await authFetch(`/api/public/users/${encodeURIComponent(email)}/carts/${cartId}/payments/${address.payment}/order`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ recipientName: address.recipient.trim(), recipientPhone: address.phone.trim(), shippingAddress: address.shippingAddress.trim(), orderNote: address.note.trim() }) })
      const body = await parseBody(response)
      if (!response.ok) throw new Error(errorText(body, 'Không thể đặt đơn hàng.'))
      setCart([]); await loadOrders(); go('orders')
    } catch (reason) { if (reason.message !== 'SESSION_EXPIRED') setError(reason.message) } finally { setBusy(false) }
  }
  const loadAdminOrders = async () => {
    const response = await authFetch('/api/admin/orders?pageSize=100')
    const body = await parseBody(response)
    if (!dataResponse(response)) {
      if (response.status === 400 && /no orders/i.test(errorText(body, ''))) { setAdminOrders([]); return [] }
      throw new Error(errorText(body, 'Không thể tải danh sách đơn hàng.'))
    }
    const nextOrders = body?.content || []
    setAdminOrders(nextOrders)
    return nextOrders
  }
  const updateAdminOrder = async (order, nextStatus) => {
    if (nextStatus === order.orderStatus) return true
    setError(''); setBusy(true)
    try {
      const response = await authFetch(`/api/admin/users/${encodeURIComponent(order.email)}/orders/${order.orderId}/orderStatus/${encodeURIComponent(nextStatus)}`, { method: 'PUT' })
      const body = await parseBody(response)
      if (!response.ok) throw new Error(errorText(body, 'Không thể cập nhật trạng thái đơn hàng.'))
      setAdminOrders((items) => items.map((item) => String(item.orderId) === String(order.orderId) ? body : item))
      return true
    } catch (reason) { setError(reason.message); return false } finally { setBusy(false) }
  }
  const openAdmin = async () => {
    if (!token) return go('login')
    if (!isAdmin) { setPage('home'); return }
    go('admin'); setBusy(true)
    try { const usersResponse = await authFetch('/api/admin/users?pageSize=100'); const users = await parseBody(usersResponse); if (!dataResponse(usersResponse)) throw new Error(errorText(users, 'Tài khoản này không có quyền quản trị.')); localStorage.setItem('lumiUserRole', 'ADMIN'); setRole('ADMIN'); setAdminUsers(users?.content || []); await Promise.all([loadApiProducts(), loadAdminOrders()]) } catch (reason) { setError(reason.message) } finally { setBusy(false) }
  }
  const createProduct = async (event) => {
    event.preventDefault(); setError(''); setBusy(true)
    try {
      const { categoryId, imageFiles, ...payload } = newProduct
      const response = await authFetch(`/api/admin/categories/${categoryId}/product`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...payload, quantity: Number(payload.quantity), price: Number(payload.price), discount: Number(payload.discount) }),
      })
      let body = await parseBody(response)
      if (!response.ok) throw new Error(errorText(body, 'Không thể thêm sản phẩm.'))

      if (imageFiles.length) {
        const formData = new FormData()
        imageFiles.forEach((file) => formData.append('images', file))
        const imageResponse = await authFetch(`/api/admin/products/${body.productId}/images`, { method: 'POST', body: formData })
        body = await parseBody(imageResponse)
        if (!imageResponse.ok) throw new Error(errorText(body, 'Sản phẩm đã tạo nhưng không thể upload ảnh.'))
      }

      const categoryName = apiCategories.find((item) => String(item.categoryId) === String(categoryId))?.categoryName || 'LUMI Edit'
      setApiProducts((items) => [...items, { ...body, imageUrl: productImage(body, categoryName), category: categoryName, badge: imageFiles.length ? 'Ảnh đã upload' : 'Ảnh minh hoạ' }])
      setNewProduct({ categoryId: '1', productName: '', description: '', quantity: '10', price: '', discount: '0', imageFiles: [] })
    } catch (reason) { setError(reason.message) } finally { setBusy(false) }
  }
  const updateProduct = async (item, changes) => {
    setError(''); setBusy(true)
    try {
      const response = await authFetch(`/api/admin/products/${item.productId}`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productName: changes.productName, description: changes.description, quantity: Number(changes.quantity), price: Number(changes.price), discount: Number(changes.discount) }),
      })
      let body = await parseBody(response)
      if (!response.ok) throw new Error(errorText(body, 'Không thể cập nhật sản phẩm.'))
      if (changes.imageFiles?.length) {
        const formData = new FormData()
        changes.imageFiles.forEach((file) => formData.append('images', file))
        const imageResponse = await authFetch(`/api/admin/products/${item.productId}/images`, { method: 'POST', body: formData })
        body = await parseBody(imageResponse)
        if (!imageResponse.ok) throw new Error(errorText(body, 'Sản phẩm đã lưu nhưng không thể upload ảnh.'))
      }
      setApiProducts((items) => items.map((current) => String(current.productId) === String(item.productId)
        ? { ...current, ...body, imageUrl: productImage(body, current.category), category: current.category, badge: changes.imageFiles?.length ? 'Ảnh đã upload' : current.badge }
        : current))
      return true
    } catch (reason) { setError(reason.message); return false } finally { setBusy(false) }
  }
  const deleteProduct = async (item) => {
    if (!window.confirm(`Xóa “${item.productName}”? Thao tác này không thể hoàn tác.`)) return false
    setError(''); setBusy(true)
    try {
      const response = await authFetch(`/api/admin/products/${item.productId}`, { method: 'DELETE' })
      const body = await parseBody(response)
      if (!response.ok) throw new Error(errorText(body, 'Không thể xóa sản phẩm.'))
      setApiProducts((items) => items.filter((current) => String(current.productId) !== String(item.productId)))
      return true
    } catch (reason) { setError(reason.message); return false } finally { setBusy(false) }
  }
  const applyProductImageChange = (item, body) => setApiProducts((items) => items.map((current) => String(current.productId) === String(item.productId)
    ? { ...current, ...body, imageUrl: productImage(body, current.category), category: current.category, badge: body.images?.length ? 'Ảnh đã upload' : 'Ảnh minh hoạ' }
    : current))
  const setPrimaryProductImage = async (item, imageId) => {
    setError(''); setBusy(true)
    try {
      const response = await authFetch(`/api/admin/products/${item.productId}/images/${imageId}/primary`, { method: 'PUT' })
      const body = await parseBody(response)
      if (!response.ok) throw new Error(errorText(body, 'Không thể đổi ảnh chính.'))
      applyProductImageChange(item, body)
      return true
    } catch (reason) { setError(reason.message); return false } finally { setBusy(false) }
  }
  const deleteProductImage = async (item, imageId) => {
    if (!window.confirm('Xóa ảnh này khỏi sản phẩm?')) return false
    setError(''); setBusy(true)
    try {
      const response = await authFetch(`/api/admin/products/${item.productId}/images/${imageId}`, { method: 'DELETE' })
      const body = await parseBody(response)
      if (!response.ok) throw new Error(errorText(body, 'Không thể xóa ảnh.'))
      applyProductImageChange(item, body)
      return true
    } catch (reason) { setError(reason.message); return false } finally { setBusy(false) }
  }
  const registerField = (key, label, type = 'text', options = {}) => <label><span className="field-label">{label}<b>*</b></span><input required type={type} value={register[key]} minLength={options.minLength} pattern={options.pattern} inputMode={options.inputMode} autoComplete={options.autoComplete} onChange={(event) => setRegister({ ...register, [key]: event.target.value })} /></label>

  return <div className="lumi-app">
    <header className="lumi-header"><button className="lumi-brand" onClick={() => go('home')}><span>L</span>LUMI <i>SKIN</i></button><nav><button className={page === 'home' ? 'active' : ''} onClick={() => go('home')}>Trang chủ / Home</button><button className={page === 'shop' ? 'active' : ''} onClick={() => go('shop')}>Mua sắm / Shop</button>{token && !isAdmin && <button className={page === 'orders' ? 'active' : ''} onClick={() => go('orders')}>Đơn của tôi / My orders</button>}{token && isAdmin && <button className={page === 'admin' ? 'active' : ''} onClick={openAdmin}>Quản trị / Admin</button>}</nav><div className="header-tools">{token ? <button className="sign-out" onClick={signOut}>Đăng xuất / Sign out</button> : <button onClick={() => go('login')}>Đăng nhập / Sign in</button>}{token && !isAdmin && <button className="bag" onClick={() => go('cart')}>Giỏ hàng / Bag <span>{count}</span></button>}</div></header>
    {error && <aside className="error-toast"><strong>×</strong>{error}<button onClick={() => setError('')}>Dismiss</button></aside>}
    <main key={page} className="page-transition">
      {page === 'home' && <Home products={catalog} go={go} openDetail={openDetail} add={add} />}
      {page === 'shop' && <section className="lumi-wrap shop"><div className="shop-intro"><p>LUMI SKIN SHOP</p><h1>Chăm da mỗi ngày,<br /><em>rạng rỡ tự nhiên.</em></h1><span>Những sản phẩm dịu nhẹ, dễ dùng cho làn da và nhịp sống thường ngày.</span></div><div className="shop-tools"><label className="product-search">Tìm sản phẩm / Search<input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Ví dụ: CeraVe, toner…" /></label></div><div className="filters">{categories.map((item) => <button key={item} className={category === item ? 'selected' : ''} onClick={() => setCategory(item)}>{item}</button>)}</div>{search.trim() && <p className="search-result">{shown.length} sản phẩm phù hợp với “{search.trim()}”</p>}<div key={`${category}-${search}`} className="product-grid product-grid-transition">{shown.map((item) => <ProductCard key={item.productId} item={item} open={openDetail} add={add} />)}</div></section>}
      {page === 'detail' && product && <ProductDetail item={product} amount={amount} setAmount={setAmount} add={add} go={go} />}
      {page === 'cart' && <CartPage cart={cart} subtotal={subtotal} update={updateCart} go={go} />}
      {page === 'checkout' && <Checkout cart={cart} subtotal={subtotal} address={address} setAddress={setAddress} checkout={checkout} go={go} />}
      {page === 'orders' && <Orders orders={orders} email={email} go={go} />}
      {page === 'about' && <InfoPage eyebrow="VỀ LUMI SKIN" title="Chăm da thật nhẹ nhàng." intro="LUMI SKIN là dự án e-commerce portfolio được xây dựng để thực hành trải nghiệm mua sắm, kiểm thử API và QA Testing." sections={[['Câu chuyện của chúng mình', 'Chúng mình tin rằng skincare không cần phức tạp. Một routine nhỏ, sản phẩm phù hợp và cảm giác dễ chịu mỗi ngày đã là đủ.'], ['Dự án học tập minh bạch', 'Sản phẩm, giá và chính sách trên website là dữ liệu minh hoạ phục vụ học tập. LUMI SKIN không đại diện cho hay là đại lý của bất kỳ thương hiệu nào.']]} go={go} />}
      {page === 'contact' && <InfoPage eyebrow="LIÊN HỆ" title="Mình luôn sẵn sàng lắng nghe." intro="Bạn có thể để lại góp ý về trải nghiệm website, dữ liệu sản phẩm hoặc báo lỗi trong quá trình sử dụng." sections={[['Email', 'hello@lumiskin.demo'], ['Thời gian phản hồi', 'Đây là dự án portfolio cá nhân; các yêu cầu minh hoạ sẽ được phản hồi trong thời gian phù hợp.'], ['Lưu ý', 'Không gửi thông tin thanh toán, mật khẩu hoặc dữ liệu cá nhân nhạy cảm qua biểu mẫu minh hoạ.']]} go={go} />}
      {page === 'shipping' && <InfoPage eyebrow="HỖ TRỢ MUA HÀNG" title="Giao hàng rõ ràng, nhẹ nhàng." intro="Nội dung này là chính sách mẫu để mô phỏng một hành trình mua sắm hoàn chỉnh trong dự án portfolio." sections={[['Phí giao hàng', 'Miễn phí giao hàng cho đơn từ 600.000 ₫. Các đơn dưới mức này có phí giao hàng mẫu là 30.000 ₫.'], ['Thời gian giao', 'Đơn hàng minh hoạ hiển thị thời gian dự kiến từ 1–2 ngày. Không có hoạt động giao hàng thực tế.'], ['Theo dõi đơn', 'Sau khi đặt hàng, bạn có thể xem trạng thái tại trang Đơn của tôi.']]} go={go} />}
      {page === 'returns' && <InfoPage eyebrow="HỖ TRỢ MUA HÀNG" title="Chính sách đổi trả mẫu." intro="LUMI SKIN hiện không bán hàng thực tế. Chính sách này được đưa vào để hoàn thiện trải nghiệm và phục vụ kiểm thử UI." sections={[['Điều kiện minh hoạ', 'Sản phẩm còn nguyên vẹn, chưa qua sử dụng và có yêu cầu trong vòng 7 ngày kể từ khi nhận hàng.'], ['Quy trình', 'Liên hệ qua email, cung cấp mã đơn hàng, sau đó hệ thống sẽ ghi nhận yêu cầu đổi trả minh hoạ.'], ['Hoàn tiền', 'Không có giao dịch hay hoàn tiền thật được thực hiện trên website portfolio này.']]} go={go} />}
      {page === 'payment' && <InfoPage eyebrow="HỖ TRỢ MUA HÀNG" title="Thanh toán an tâm." intro="Checkout hiện mô phỏng phương thức thanh toán để bạn thực hành luồng UI và kiểm thử đơn hàng." sections={[['Phương thức mẫu', 'Thanh toán khi nhận hàng và thanh toán thẻ khi nhận hàng đều là lựa chọn minh hoạ.'], ['Bảo mật', 'Website không thu thập, lưu trữ hoặc xử lý số thẻ, tài khoản ngân hàng hay thông tin thanh toán thật.'], ['Xác nhận đơn', 'Sau khi hoàn tất, đơn mẫu xuất hiện trong trang Đơn của tôi.']]} go={go} />}
      {page === 'privacy' && <InfoPage eyebrow="QUYỀN RIÊNG TƯ" title="Dữ liệu của bạn được tôn trọng." intro="LUMI SKIN là ứng dụng học tập chạy cục bộ; phần này mô tả cách dự án xử lý dữ liệu ở mức minh hoạ." sections={[['Dữ liệu tài khoản', 'Email và thông tin đăng ký được dùng để mô phỏng đăng nhập và trải nghiệm mua sắm trong backend cục bộ.'], ['Mật khẩu', 'Mật khẩu được backend mã hoá; giao diện không hiển thị mật khẩu hoặc chuỗi hash của tài khoản.'], ['Không chia sẻ dữ liệu', 'Dự án không tích hợp quảng cáo, theo dõi bên thứ ba hay cổng thanh toán thực tế.']]} go={go} />}
      {page === 'terms' && <InfoPage eyebrow="ĐIỀU KHOẢN SỬ DỤNG" title="Sử dụng để học, thử và khám phá." intro="Các tính năng của LUMI SKIN được xây dựng cho mục đích portfolio, kiểm thử manual, API Testing và automation testing." sections={[['Phạm vi', 'Không sử dụng website để mua bán, thanh toán hoặc cung cấp dữ liệu nhạy cảm thực tế.'], ['Nội dung thương hiệu', 'Tên sản phẩm và thương hiệu được dùng làm dữ liệu demo; LUMI SKIN không có quan hệ thương mại với các thương hiệu đó.'], ['Thay đổi', 'Dữ liệu sản phẩm và trải nghiệm có thể được cập nhật để phục vụ việc học và kiểm thử.']]} go={go} />}
      {page === 'help' && <InfoPage eyebrow="HƯỚNG DẪN MUA HÀNG" title="Bắt đầu routine của bạn." intro="Chỉ với vài bước, bạn có thể trải nghiệm toàn bộ hành trình mua sắm mô phỏng trên LUMI SKIN." sections={[['1. Khám phá sản phẩm', 'Vào Shop, chọn danh mục, mở trang chi tiết để xem ảnh và thông tin sản phẩm.'], ['2. Thêm vào giỏ', 'Chọn số lượng phù hợp rồi thêm sản phẩm vào Bag. Chức năng này dành cho tài khoản User.'], ['3. Checkout và theo dõi', 'Điền địa chỉ giao hàng mẫu, chọn phương thức thanh toán, đặt đơn và xem lại tại Đơn của tôi.']]} go={go} />}
      {page === 'login' && <Auth variant="artwork" title="Welcome back." subtitle="Sign in to save your rituals and follow your orders." imageSrc="/images/lumi-register-hero.png" imageAlt="LUMI SKIN skincare collection"><form onSubmit={submitLogin}><label>Email<input required type="email" value={login.email} onChange={(event) => setLogin({ ...login, email: event.target.value })} /></label><label>Password<input required type="password" value={login.password} onChange={(event) => setLogin({ ...login, password: event.target.value })} /></label><button className="dark-button full" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button><p>New to LUMI? <button type="button" onClick={() => go('register')}>Create an account</button></p></form></Auth>}
      {page === 'register' && <Auth variant="artwork" title="Start your glow ritual." subtitle="Tạo tài khoản để lưu routine và mua sắm nhẹ nhàng hơn." imageSrc="/images/lumi-register-hero.png" imageAlt="LUMI SKIN skincare collection"><form onSubmit={submitRegister}>{registerField('fullName', 'Họ và tên / Full name', 'text', { minLength: 2, autoComplete: 'name' })}<div className="form-grid">{registerField('mobileNumber', 'Số điện thoại / Mobile number', 'tel', { pattern: '0[0-9]{9}', inputMode: 'numeric', autoComplete: 'tel' })}{registerField('email', 'Email', 'email', { autoComplete: 'email' })}</div>{registerField('password', 'Mật khẩu / Password', 'password', { minLength: 8, autoComplete: 'new-password' })}{registerField('confirmPassword', 'Xác nhận mật khẩu / Confirm password', 'password', { minLength: 8, autoComplete: 'new-password' })}<small className="password-hint">Ít nhất 8 ký tự, gồm chữ và số.</small><label className="terms-check"><input required type="checkbox" checked={register.termsAccepted} onChange={(event) => setRegister({ ...register, termsAccepted: event.target.checked })} /><span>Tôi đồng ý với <button type="button" onClick={() => go('terms')}>Điều khoản sử dụng</button> và <button type="button" onClick={() => go('privacy')}>Chính sách bảo mật</button>.</span></label><small className="register-note">Bạn sẽ điền địa chỉ giao hàng khi đặt đơn.</small><button className="dark-button full" disabled={busy}>{busy ? 'Đang tạo…' : 'Tạo tài khoản / Create account'}</button><p>Đã có tài khoản? <button type="button" onClick={() => go('login')}>Đăng nhập</button></p></form></Auth>}
      {page === 'admin' && isAdmin && <Admin users={adminUsers} products={apiProducts} categories={apiCategories} orders={adminOrders} form={newProduct} setForm={setNewProduct} submit={createProduct} updateProduct={updateProduct} deleteProduct={deleteProduct} setPrimaryProductImage={setPrimaryProductImage} deleteProductImage={deleteProductImage} updateOrder={updateAdminOrder} refresh={openAdmin} busy={busy} />}
    </main>
    <Footer go={go} token={token} isAdmin={isAdmin} />
  </div>
}

function InfoPage({ eyebrow, title, intro, sections, go }) {
  return <section className="lumi-wrap info-page"><button className="back" onClick={() => go('home')}>← Back to home</button><header><p>{eyebrow}</p><h1>{title}</h1><span>{intro}</span></header><div className="info-page-grid">{sections.map(([heading, content]) => <article key={heading}><h2>{heading}</h2><p>{content}</p></article>)}</div><aside className="info-page-note"><strong>LUMI SKIN PORTFOLIO</strong><span>Thông tin trên trang này là nội dung minh hoạ, không phải chính sách thương mại có hiệu lực.</span></aside></section>
}

function Footer({ go, token, isAdmin }) {
  const openOrders = () => go(!token ? 'login' : isAdmin ? 'admin' : 'orders')
  return <footer className="site-footer"><div className="site-footer-grid"><section className="footer-brand"><button className="lumi-brand" onClick={() => go('home')}><span>L</span>LUMI <i>SKIN</i></button><p>Skincare dịu nhẹ cho những routine nhỏ mỗi ngày.</p><button className="footer-contact" onClick={() => go('contact')}>✉ Liên hệ LUMI SKIN</button></section><section><h2>Về LUMI</h2><button onClick={() => go('about')}>Câu chuyện thương hiệu</button><button onClick={() => go('about')}>Về chúng tôi</button><button onClick={() => go('contact')}>Liên hệ</button></section><section><h2>Hỗ trợ</h2><button onClick={() => go('shipping')}>Giao hàng</button><button onClick={() => go('returns')}>Đổi trả sản phẩm</button><button onClick={() => go('payment')}>Thanh toán</button><button onClick={() => go('privacy')}>Chính sách bảo mật</button><button onClick={() => go('terms')}>Điều khoản sử dụng</button></section><section><h2>Tài khoản</h2><button onClick={openOrders}>{isAdmin ? 'Trang quản trị' : 'Đơn hàng của tôi'}</button><button onClick={() => go('help')}>Hướng dẫn mua hàng</button><button onClick={() => go('shop')}>Khám phá sản phẩm</button></section></div><div className="footer-bottom"><span>© 2026 LUMI SKIN — Dự án học tập & portfolio.</span><span>Ảnh minh hoạ: Unsplash · Không phải đại lý chính thức.</span></div></footer>
}

function Home({ products, go, openDetail, add }) { return <><section className="lumi-hero"><div><p>KOREAN SKINCARE, SIMPLIFIED</p><h1>Làn da dịu êm,<br /><em>rạng rỡ mỗi ngày.</em></h1><span>Những sản phẩm thân thiện và thói quen nhỏ để chăm da thoải mái hơn mỗi ngày.</span><aside><button className="dark-button" onClick={() => go('shop')}>Mua sắm / Shop now →</button><button className="quiet-button" onClick={() => go('shop')}>Khám phá / Explore</button></aside></div><figure><b>NHẸ DỊU.<br />HIỆU QUẢ.</b><img src="https://images.unsplash.com/photo-1612817288484-6f916006741a?auto=format&fit=crop&w=1200&q=85" alt="Bộ sưu tập chăm sóc da LUMI SKIN" /></figure></section><div className="benefit-strip"><span>✦ Miễn phí giao hàng từ 600.000 ₫</span><span>✦ Công thức dịu nhẹ cho da</span><span>✦ Phù hợp với nhịp sống mỗi ngày</span></div><section className="lumi-wrap collection-section"><div className="section-heading"><div><p>LUMI EDIT</p><h2>Nghi thức nhỏ. Da dễ chịu.</h2></div><button onClick={() => go('shop')}>Xem tất cả / Explore all →</button></div><div className="product-grid">{products.slice(0, 3).map((item) => <ProductCard key={item.productId} item={item} open={openDetail} add={add} />)}</div>{!products.length && <p className="muted">Đăng nhập để tải sản phẩm từ hệ thống.</p>}</section><section className="ritual"><div><p>NGHI THỨC CỦA BẠN</p><h2>Chăm da theo cách phù hợp với bạn.</h2><span>Từ bước làm sạch đầu tiên đến lớp dưỡng cuối cùng, tạo một routine thật nhẹ nhàng cho riêng bạn.</span><button className="light-button" onClick={() => go('shop')}>Khám phá routine</button></div><img src="https://images.unsplash.com/photo-1616394584738-fc6e612e71b9?auto=format&fit=crop&w=1100&q=85" alt="Nghi thức chăm sóc da dịu nhẹ" /></section></> }
function ProductCard({ item, open, add }) { return <article className="lumi-product"><button className="product-photo" onClick={() => open(item)}>{item.imageUrl ? <img src={item.imageUrl} alt={item.productName} /> : <span className="product-no-image">Chưa có ảnh</span>}<small>{item.badge || 'LUMI pick'}</small></button><div><p>{item.category || 'LUMI EDIT'}</p><button className="product-name" onClick={() => open(item)}>{item.productName}</button><span className="product-desc">{item.description}</span><footer><aside><strong>{money(item.specialPrice)}</strong>{item.discount > 0 && <del>{money(item.price)}</del>}</aside><button className="plus" onClick={() => add(item)}>+</button></footer></div></article> }
function ProductDetail({ item, amount, setAmount, add, go }) {
  const gallery = productGallery(item, item.category)
  const [selectedImage, setSelectedImage] = useState(gallery[0])
  useEffect(() => setSelectedImage(gallery[0]), [item.productId, item.image])
  return <section className="lumi-wrap detail"><button className="back" onClick={() => go('shop')}>← Back to shop</button><div className="detail-grid"><div>{selectedImage ? <img className="detail-main" src={selectedImage} alt={item.productName} /> : <div className="detail-no-image">Chưa có ảnh sản phẩm</div>}<div className="thumbs">{gallery.map((image, index) => <button key={image} className={selectedImage === image ? 'selected' : ''} onClick={() => setSelectedImage(image)} aria-label={`Xem ảnh ${index + 1} của ${item.productName}`}><img src={image} alt="" /></button>)}</div></div><article><p>{item.category || 'LUMI EDIT'}</p><h1>{item.productName}</h1><h2>{money(item.specialPrice)} {item.discount > 0 && <del>{money(item.price)}</del>}</h2><span>{item.description}</span><ul><li>✓ Skin-comfort focused</li><li>✓ Thoughtfully formulated</li><li>✓ Made for daily rituals</li></ul><div className="purchase"><div className="stepper"><button onClick={() => setAmount(Math.max(1, amount - 1))}>−</button><b>{amount}</b><button onClick={() => setAmount(Math.min(item.quantity, amount + 1))}>+</button></div><button className="dark-button" onClick={() => add(item, amount)}>Add to bag · {money(item.specialPrice * amount)}</button></div><small>{item.quantity} in stock · Ships in 1–2 days</small></article></div></section>
}
function CartPage({ cart, subtotal, update, go }) { return <section className="lumi-wrap basket"><div className="page-heading"><p>YOUR BAG</p><h1>Make space for glow.</h1></div>{cart.length === 0 ? <Empty go={go} /> : <div className="cart-grid"><div>{cart.map((item) => <article className="cart-line" key={item.productId}><img src={item.imageUrl} alt={item.productName} /><div><p>{item.category || 'LUMI EDIT'}</p><h2>{item.productName}</h2><span>{money(item.specialPrice)}</span><button onClick={() => update(item.productId, 0)}>Remove</button></div><div className="stepper"><button onClick={() => update(item.productId, item.cartQuantity - 1)}>−</button><b>{item.cartQuantity}</b><button onClick={() => update(item.productId, item.cartQuantity + 1)}>+</button></div><strong>{money(item.specialPrice * item.cartQuantity)}</strong></article>)}</div><Summary subtotal={subtotal} action="Proceed to checkout" onClick={() => go('checkout')} /></div>}</section> }
function Summary({ subtotal, action, onClick, submit = false }) { const shipping = subtotal >= 600000 ? 0 : 30000; return <aside className="summary"><p>ORDER SUMMARY</p><h2>Your ritual</h2><div><span>Subtotal</span><b>{money(subtotal)}</b></div><div><span>Delivery</span><b>{shipping ? money(shipping) : 'Complimentary'}</b></div><div className="total"><span>Total</span><b>{money(subtotal + shipping)}</b></div><button type={submit ? 'submit' : 'button'} className="dark-button full" onClick={onClick}>{action} →</button><small>Free delivery on orders over 600.000 ₫</small></aside> }
function Checkout({ cart, subtotal, address, setAddress, checkout, go }) { const field = (key, label, type = 'text') => <label>{label}<input type={type} required value={address[key]} pattern={key === 'phone' ? '0[0-9]{9}' : undefined} inputMode={key === 'phone' ? 'numeric' : undefined} onChange={(event) => setAddress({ ...address, [key]: event.target.value })} /></label>; return <section className="lumi-wrap checkout"><div className="page-heading"><p>CHECKOUT</p><h1>A few details away.</h1></div>{cart.length === 0 ? <Empty go={go} /> : <form className="checkout-grid" onSubmit={checkout}><article className="checkout-card"><h2>Delivery details</h2><div className="form-grid">{field('recipient', 'Recipient name')}{field('phone', 'Phone number', 'tel')}</div><label>Địa chỉ giao hàng / Delivery address<textarea required minLength="10" value={address.shippingAddress} placeholder="Ví dụ: Nhà 16A, ngõ 102 đường Láng, phường Láng Thượng, Hà Nội." onChange={(event) => setAddress({ ...address, shippingAddress: event.target.value })} /></label><label>Order note <small>(optional)</small><textarea value={address.note} onChange={(event) => setAddress({ ...address, note: event.target.value })} /></label><h2>Payment</h2><div className="payments">{[['CASH', 'Cash on delivery'], ['CARD', 'Card on delivery']].map(([value, label]) => <label className={address.payment === value ? 'picked' : ''} key={value}><input type="radio" name="payment" checked={address.payment === value} onChange={() => setAddress({ ...address, payment: value })} />{label}</label>)}</div></article><Summary subtotal={subtotal} action="Place order" submit /></form>}</section> }
function Orders({ orders, email, go }) { const [expandedOrderId, setExpandedOrderId] = useState(null); return <section className="lumi-wrap orders"><div className="page-heading"><p>MY ORDERS</p><h1>Your LUMI rituals.</h1><span>{email}</span></div>{orders.length === 0 ? <Empty go={go} /> : <div className="order-list">{orders.map((order) => <article key={order.orderId}><div><small>{order.orderStatus}</small><h2>Order {order.orderId}</h2><span>{order.orderDate} · {order.orderItems.reduce((sum, item) => sum + Number(item.quantity ?? item.cartQuantity ?? 0), 0)} item(s)</span></div><strong>{money(order.totalAmount)}</strong><footer>{order.orderItems.map((item) => <span key={item.productId || item.product?.productId}>{item.productName || item.product?.productName} × {item.quantity ?? item.cartQuantity}</span>)}<button className="secondary-action" onClick={() => setExpandedOrderId(expandedOrderId === order.orderId ? null : order.orderId)}>{expandedOrderId === order.orderId ? 'Ẩn chi tiết' : 'Xem chi tiết'}</button>{expandedOrderId === order.orderId && <div className="order-shipping-detail"><b>Giao đến: {order.recipientName || 'Chưa lưu thông tin'}</b><span>{order.recipientPhone || '—'}</span><span>{order.shippingAddress || 'Đơn cũ chưa có địa chỉ giao hàng.'}</span>{order.orderNote && <span>Ghi chú: {order.orderNote}</span>}<span>Thanh toán: {order.payment?.paymentMethod || '—'}</span></div>}</footer></article>)}</div>}</section> }
function Empty({ go }) { return <div className="empty"><h2>Your bag is feeling light.</h2><p>Find a gentle new ritual for your skin.</p><button className="dark-button" onClick={() => go('shop')}>Explore products</button></div> }
function Auth({ title, subtitle, variant = '', imageSrc = 'https://images.unsplash.com/photo-1611080541599-8c6dbde6ed28?auto=format&fit=crop&w=1100&q=85', imageAlt = 'Skincare ritual', children }) { return <section className={`auth${variant ? ` auth--${variant}` : ''}`}><img src={imageSrc} alt={imageAlt} /><article><p>LUMI SKIN MEMBERS</p><h1>{title}</h1><span>{subtitle}</span>{children}</article></section> }
function Admin({ users, products, categories, orders, form, setForm, submit, updateProduct, deleteProduct, setPrimaryProductImage, deleteProductImage, updateOrder, refresh, busy }) {
  const [editingId, setEditingId] = useState(null)
  const [draft, setDraft] = useState(null)
  const [orderFilter, setOrderFilter] = useState('ALL')
  const [expandedOrderId, setExpandedOrderId] = useState(null)
  const orderStatuses = ['Order Accepted', 'Confirmed', 'Shipping', 'Delivered', 'Cancelled']
  const visibleOrders = orderFilter === 'ALL' ? orders : orders.filter((order) => order.orderStatus === orderFilter)
  const field = (key, label, type = 'text') => <label>{label}<input required type={type} value={form[key]} onChange={(event) => setForm({ ...form, [key]: event.target.value })} /></label>
  const edit = (item) => { setEditingId(item.productId); setDraft({ productName: item.productName, description: item.description, quantity: item.quantity, price: item.price, discount: item.discount, imageFiles: [] }) }
  const save = async (event, item) => { event.preventDefault(); if (await updateProduct(item, draft)) { setEditingId(null); setDraft(null) } }

  return <section className="lumi-wrap admin">
    <header><div><p>LUMI ADMIN</p><h1>Quản lý cửa hàng.</h1><span>Quản lý danh mục gốc, sản phẩm và tài khoản khách hàng trong một nơi rõ ràng.</span></div><button className="light-button" onClick={refresh}>Tải lại / Refresh</button></header>
    <div className="stats"><aside><b>{products.length}</b><span>Sản phẩm / Products</span></aside><aside><b>{users.length}</b><span>Khách hàng / Customers</span></aside><aside><b>{orders.length}</b><span>Đơn hàng / Orders</span></aside></div>
    <div className="admin-grid">
      <form onSubmit={submit}><p>THÊM SẢN PHẨM</p><h2>Thêm sản phẩm mới</h2><span className="muted">Chọn danh mục có sẵn, điền thông tin và đính kèm ảnh chính cùng ảnh phụ từ máy.</span><label>Danh mục / Category<select required disabled={!categories.length} value={form.categoryId} onChange={(event) => setForm({ ...form, categoryId: event.target.value })}>{categories.length ? categories.map((item) => <option key={item.categoryId} value={item.categoryId}>{item.categoryName}</option>) : <option value="">Hãy chạy backend rồi bấm Tải lại</option>}</select></label>{!categories.length && <small className="muted">Danh mục được lấy từ backend để thêm sản phẩm đúng nơi.</small>}{field('productName', 'Tên sản phẩm / Product name')}{field('description', 'Mô tả / Description')}<div className="form-grid">{field('quantity', 'Số lượng / Quantity', 'number')}{field('price', 'Giá (VND)', 'number')}</div>{field('discount', 'Giảm giá (%)', 'number')}<label>Ảnh sản phẩm <small>(có thể chọn nhiều ảnh)</small><input type="file" multiple accept="image/png,image/jpeg,image/webp" onChange={(event) => setForm({ ...form, imageFiles: Array.from(event.target.files || []) })} /></label>{form.imageFiles.length > 0 && <small className="muted">Đã chọn {form.imageFiles.length} ảnh.</small>}<button className="dark-button full" disabled={busy || !categories.length}>{busy ? 'Đang lưu…' : 'Thêm sản phẩm / Add product'}</button></form>
      <article><p>KHÁCH HÀNG</p><h2>Tài khoản khách hàng</h2><span className="muted">Không hiển thị thông tin mật khẩu, kể cả dạng mã hoá. Xóa vĩnh viễn tài khoản chưa được bật để bảo toàn lịch sử đơn hàng.</span><div className="customers">{users.map((user) => <div key={user.userId}><b>{user.firstName?.slice(0, 1) || 'U'}</b><span><strong>{user.firstName} {user.lastName}</strong>{user.email}</span><small>#{user.userId}</small></div>)}{!users.length && !busy && <p className="muted">Chưa tải dữ liệu khách hàng.</p>}</div></article>
    </div>
    <section className="admin-products"><div className="admin-products-heading"><div><p>SẢN PHẨM</p><h2>Quản lý catalog</h2><span className="muted">Sửa thông tin hoặc xóa sản phẩm. Xóa sẽ có bước xác nhận.</span></div><b>{products.length} sản phẩm</b></div><div className="admin-product-list">{products.map((item) => editingId === item.productId ? <form key={item.productId} className="admin-product-edit" onSubmit={(event) => save(event, item)}><div className="form-grid"><label>Tên sản phẩm<input required value={draft.productName} onChange={(event) => setDraft({ ...draft, productName: event.target.value })} /></label><label>Mô tả<input required value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} /></label><label>Số lượng<input required type="number" min="0" value={draft.quantity} onChange={(event) => setDraft({ ...draft, quantity: event.target.value })} /></label><label>Giá (VND)<input required type="number" min="0" value={draft.price} onChange={(event) => setDraft({ ...draft, price: event.target.value })} /></label><label>Giảm giá (%)<input required type="number" min="0" max="100" value={draft.discount} onChange={(event) => setDraft({ ...draft, discount: event.target.value })} /></label><label>Thêm ảnh <small>(có thể chọn nhiều ảnh)</small><input type="file" multiple accept="image/png,image/jpeg,image/webp" onChange={(event) => setDraft({ ...draft, imageFiles: Array.from(event.target.files || []) })} /></label></div>{draft.imageFiles.length > 0 && <small className="muted">Sẽ thêm {draft.imageFiles.length} ảnh khi lưu.</small>}<div className="admin-image-manager">{(item.images || []).map((image) => <figure key={image.imageId}><img src={`${API}/api/public/images/${encodeURIComponent(image.fileName)}`} alt="" /><figcaption>{item.image === image.fileName && <b>Ảnh chính</b>}<button type="button" className="secondary-action" disabled={busy || item.image === image.fileName} onClick={() => setPrimaryProductImage(item, image.imageId)}>Đặt chính</button><button type="button" className="danger-action" disabled={busy} onClick={() => deleteProductImage(item, image.imageId)}>Xóa ảnh</button></figcaption></figure>)}</div><div className="admin-actions"><button className="dark-button" disabled={busy}>Lưu thay đổi</button><button type="button" className="secondary-action" onClick={() => { setEditingId(null); setDraft(null) }}>Hủy</button></div></form> : <article key={item.productId} className="admin-product-row"><img src={item.imageUrl} alt="" /><div><small>{item.category}</small><strong>{item.productName}</strong><span>{money(item.specialPrice)} · Còn {item.quantity}</span></div><div className="admin-actions"><button className="secondary-action" onClick={() => edit(item)}>Sửa</button><button className="danger-action" disabled={busy} onClick={() => deleteProduct(item)}>Xóa</button></div></article>)}</div></section>
    <section className="admin-orders"><div className="admin-products-heading"><div><p>ĐƠN HÀNG</p><h2>Quản lý đơn hàng</h2><span className="muted">Theo dõi đơn từ khách hàng và cập nhật tiến trình xử lý.</span></div><b>{visibleOrders.length} đơn</b></div><div className="order-filters">{['ALL', ...orderStatuses].map((status) => <button key={status} className={orderFilter === status ? 'selected' : ''} onClick={() => setOrderFilter(status)}>{status === 'ALL' ? 'Tất cả' : status}</button>)}</div>{visibleOrders.length ? <div className="admin-order-list">{visibleOrders.map((order) => <article key={order.orderId}><button className="admin-order-summary" onClick={() => setExpandedOrderId(expandedOrderId === order.orderId ? null : order.orderId)}><span><small>#{order.orderId}</small><strong>{order.email}</strong><em>{order.orderDate}</em></span><span><b>{money(order.totalAmount)}</b><i>{order.orderStatus}</i></span></button>{expandedOrderId === order.orderId && <div className="admin-order-detail"><div><b>Giao đến: {order.recipientName || 'Chưa lưu thông tin'}</b><span>{order.recipientPhone || '—'}</span><span>{order.shippingAddress || 'Đơn cũ chưa có địa chỉ giao hàng.'}</span>{order.orderNote && <span>Ghi chú: {order.orderNote}</span>}<span>Thanh toán: {order.payment?.paymentMethod || '—'}</span>{(order.orderItems || []).map((item) => <span key={item.orderItemId}>{item.product?.productName || 'Sản phẩm'} × {item.quantity} · {money(item.orderedProductPrice)}</span>)}</div><label>Trạng thái<select value={order.orderStatus} disabled={busy} onChange={(event) => updateOrder(order, event.target.value)}>{orderStatuses.map((status) => <option key={status} value={status}>{status}</option>)}</select></label></div>}</article>)}</div> : <p className="muted">Chưa có đơn hàng nào khớp bộ lọc này.</p>}</section>
  </section>
}
