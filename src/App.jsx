import { useState } from 'react'

// Vite forwards /api requests to the Spring Boot server during local development.
// Keeping this relative avoids browser CORS restrictions between ports 5173 and 8080.
const API_BASE_URL = ''

const emptyRegisterForm = {
  firstName: '',
  lastName: '',
  mobileNumber: '',
  email: '',
  password: '',
  street: '',
  buildingName: '',
  city: '',
  state: '',
  country: 'Vietnam',
  pincode: '',
}

const emptyProductForm = {
  categoryId: '',
  productName: '',
  description: '',
  quantity: '10',
  price: '',
  discount: '0',
}

function getErrorMessage(body, fallback) {
  if (!body) return fallback
  if (typeof body === 'string') return body
  if (body.message) return body.message
  return Object.values(body).join(', ') || fallback
}

async function readResponse(response) {
  const text = await response.text()
  if (!text) return null
  try {
    return JSON.parse(text)
  } catch {
    return text
  }
}

export default function App() {
  const [page, setPage] = useState('products')
  const [token, setToken] = useState(() => localStorage.getItem('jwtToken') || '')
  const [loginForm, setLoginForm] = useState({ email: '', password: '' })
  const [registerForm, setRegisterForm] = useState(emptyRegisterForm)
  const [products, setProducts] = useState([])
  const [allProducts, setAllProducts] = useState([])
  const [productsLoaded, setProductsLoaded] = useState(false)
  const [adminUsers, setAdminUsers] = useState([])
  const [productForm, setProductForm] = useState(emptyProductForm)
  const [categories, setCategories] = useState([])
  const [selectedCategoryId, setSelectedCategoryId] = useState('')
  const [categoriesLoading, setCategoriesLoading] = useState(false)
  const [error, setError] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [categoryFilterLoading, setCategoryFilterLoading] = useState(false)

  const authenticatedFetch = (path, options = {}) =>
    fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers: {
        ...(options.headers || {}),
        Authorization: `Bearer ${token}`,
      },
    })

  const isDataResponse = (response) => response.ok || response.status === 302

  const storeToken = (value) => {
    const jwt =
      typeof value === 'string'
        ? value
        : value?.['jwt-token'] || value?.token || value?.jwtToken
    if (!jwt) throw new Error('API không trả JWT token.')
    localStorage.setItem('jwtToken', jwt)
    setToken(jwt)
  }

  const handleLogin = async (event) => {
    event.preventDefault()
    setError('')
    setIsLoading(true)
    try {
      const response = await fetch(`${API_BASE_URL}/api/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(loginForm),
      })
      const body = await readResponse(response)
      if (!response.ok) throw new Error(getErrorMessage(body, `Đăng nhập thất bại (${response.status}).`))
      storeToken(body)
      setPage('products')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setIsLoading(false)
    }
  }

  const handleRegister = async (event) => {
    event.preventDefault()
    setError('')
    setIsLoading(true)
    const { street, buildingName, city, state, country, pincode, ...user } = registerForm
    try {
      const response = await fetch(`${API_BASE_URL}/api/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...user,
          address: { street, buildingName, city, state, country, pincode },
        }),
      })
      const body = await readResponse(response)
      if (!response.ok) throw new Error(getErrorMessage(body, `Đăng ký thất bại (${response.status}).`))
      storeToken(body)
      setPage('products')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setIsLoading(false)
    }
  }

  // Load the complete catalog and categories without changing the selected page.
  const loadProducts = async () => {
    setError('')
    if (!token) {
      setPage('login')
      return
    }

    setIsLoading(true)
    try {
      const response = await authenticatedFetch('/api/public/products?pageSize=100')
      const body = await readResponse(response)
      // Temporary compatibility with this backend's JSON responses using HTTP 302.
      if (!isDataResponse(response)) {
        throw new Error(getErrorMessage(body, `Không tải được sản phẩm (${response.status}).`))
      }
      if (!Array.isArray(body?.content)) {
        throw new Error('API sản phẩm trả về dữ liệu không hợp lệ.')
      }
      setAllProducts(body.content)
      setProducts(body.content)
      setSelectedCategoryId('')
      setProductsLoaded(true)
      await loadCategories()
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setIsLoading(false)
    }
  }

  const filterProductsByCategory = async (categoryId) => {
    if (!token) {
      setPage('login')
      return
    }
    if (isLoading || categoryFilterLoading) return

    const id = String(categoryId)
    setError('')
    setCategoryFilterLoading(true)
    try {
      if (id === '') {
        // Use the cached complete catalog; avoid an unnecessary API request.
        if (!productsLoaded) {
          throw new Error('Vui lòng nhấn Load products để tải danh sách trước.')
        }
        setProducts(allProducts)
        setSelectedCategoryId('')
        return
      }

      const response = await authenticatedFetch(
        `/api/public/categories/${encodeURIComponent(id)}/products?pageSize=100`
      )
      const body = await readResponse(response)
      if (!isDataResponse(response)) {
        throw new Error(getErrorMessage(body, `Không lọc được sản phẩm (${response.status}).`))
      }
      if (!Array.isArray(body?.content)) {
        throw new Error('API lọc sản phẩm trả về dữ liệu không hợp lệ.')
      }

      const items = body.content
      // Some APIs expose category information on each product; use it to verify/filter.
      const categoryOf = (product) =>
        product.categoryId ?? product.category?.categoryId ?? product.category?.id
      const hasCategoryIds = items.length > 0 && items.every(
        (product) => categoryOf(product) != null
      )
      const filtered = hasCategoryIds
        ? items.filter((product) => String(categoryOf(product)) === id)
        : items

      // If the endpoint returns the complete catalog with no category metadata,
      // do not incorrectly present all products as a filtered result.
      const allIds = new Set(allProducts.map((product) => String(product.productId)))
      const appearsUnfiltered = !hasCategoryIds && allProducts.length > 1 &&
        filtered.length === allProducts.length &&
        filtered.every((product) => allIds.has(String(product.productId)))
      if (appearsUnfiltered) {
        throw new Error('API đang trả về toàn bộ sản phẩm thay vì lọc theo danh mục. Cần kiểm tra Backend.')
      }

      setProducts(filtered)
      setSelectedCategoryId(id)
      setProductsLoaded(true)
    } catch (requestError) {
      // Preserve the previous correct product list and selected category.
      setError(requestError.message)
    } finally {
      setCategoryFilterLoading(false)
    }
  }

  async function loadCategories() {
    setCategoriesLoading(true)
    try {
      const response = await authenticatedFetch('/api/public/categories?pageSize=100')
      const data = await readResponse(response)
      if (!isDataResponse(response)) {
        throw new Error(getErrorMessage(data, `Không tải được danh mục (${response.status}).`))
      }
      const categoryList = Array.isArray(data)
        ? data
        : data?.content ?? data?.categories
      if (!Array.isArray(categoryList)) {
        throw new Error('API danh mục trả về dữ liệu không hợp lệ.')
      }
      setCategories(categoryList)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setCategoriesLoading(false)
    }
  }

  const logout = () => {
    localStorage.removeItem('jwtToken')
    setToken('')
    setProducts([])
    setAllProducts([])
    setProductsLoaded(false)
    setSelectedCategoryId('')
    setCategories([])
    setError('')
    setPage('login')
  }

  const openAdmin = async () => {
    setError('')
    setPage('admin')
    setIsLoading(true)
    try {
      const [usersResponse, productsResponse] = await Promise.all([
        authenticatedFetch('/api/admin/users?pageSize=100'),
        authenticatedFetch('/api/public/products?pageSize=100'),
      ])
      const [usersBody, productsBody] = await Promise.all([
        readResponse(usersResponse),
        readResponse(productsResponse),
      ])

      if (!isDataResponse(usersResponse)) {
        throw new Error(getErrorMessage(usersBody, 'Tài khoản này không có quyền quản trị.'))
      }
      if (!isDataResponse(productsResponse)) {
        throw new Error(getErrorMessage(productsBody, 'Không tải được sản phẩm.'))
      }
      setAdminUsers(usersBody?.content || [])
      setProducts(productsBody?.content || [])
      setAllProducts(productsBody?.content || [])
      setSelectedCategoryId('')
      setProductsLoaded(true)
      await loadCategories()
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setIsLoading(false)
    }
  }

  const handleCreateProduct = async (event) => {
    event.preventDefault()
    const priceText = String(productForm.price)
    if (!/^[1-9]\d*$/.test(priceText) || !Number.isSafeInteger(Number(priceText))) {
      setError('Giá sản phẩm không hợp lệ. Vui lòng nhập số nguyên dương, ví dụ: 189000.')
      return
    }
    setError('')
    setIsLoading(true)
    try {
      const { categoryId, ...formProduct } = productForm
      const response = await authenticatedFetch(`/api/admin/categories/${categoryId}/product`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...formProduct,
          quantity: Number(formProduct.quantity),
          price: Number(formProduct.price),
          discount: Number(formProduct.discount),
        }),
      })
      const body = await readResponse(response)
      if (!response.ok) throw new Error(getErrorMessage(body, `Không tạo được sản phẩm (${response.status}).`))
      setProducts((currentProducts) => [...currentProducts, body])
      setAllProducts((currentProducts) => [...currentProducts, body])
      setProductForm(emptyProductForm)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setIsLoading(false)
    }
  }

  const deleteUser = async (userId, email) => {
    if (!window.confirm(`Xóa user ${email}? Thao tác này sẽ xóa dữ liệu user khỏi backend.`)) return
    setError('')
    setIsLoading(true)
    try {
      const response = await authenticatedFetch(`/api/admin/users/${userId}`, { method: 'DELETE' })
      const body = await readResponse(response)
      if (!response.ok) throw new Error(getErrorMessage(body, `Không xóa được user (${response.status}).`))
      setAdminUsers((currentUsers) => currentUsers.filter((user) => user.userId !== userId))
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setIsLoading(false)
    }
  }

  const field = (name, label, type = 'text', required = true) => (
  <label className="field">
    <span>
      {label}
      {required && (
        <span className="required" aria-hidden="true">
          *
        </span>
      )}
    </span>

    <input
      type={type}
      required={required}
      value={registerForm[name]}
      onChange={(event) =>
        setRegisterForm({
          ...registerForm,
          [name]: event.target.value
        })
      }
    />
  </label>
)

  return (
    <div className="app-shell">
      <header className="topbar">
        <button className="brand" onClick={() => setPage('products')} aria-label="Lumi Skin home">
            <span className="brand-mark">L</span>
            <span>LUMI SKIN</span>
        </button>
        <nav aria-label="Main navigation">
          <button className={page === 'products' ? 'active' : ''} onClick={() => setPage('products')}>Products</button>
          {!token && <button className={page === 'login' ? 'active' : ''} onClick={() => setPage('login')}>Login</button>}
          {!token && <button className={page === 'register' ? 'active' : ''} onClick={() => setPage('register')}>Register</button>}
          {token && <button className={page === 'admin' ? 'active' : ''} onClick={openAdmin}>Admin</button>}
          {token && <button onClick={logout}>Logout</button>}
        </nav>
      </header>

      <main>
        {page === 'products' && (
      <section className="hero">
        <p className="eyebrow">WELCOME TO LUMI SKIN</p>
        <h1>Healthy skin.<br /><em>Natural glow.</em></h1>
        <p>Khám phá những sản phẩm chăm sóc da dịu nhẹ dành cho bạn.</p>
        <button
          className="primary"
          onClick={loadProducts}
          disabled={isLoading}
        >
          Khám phá sản phẩm
        </button>
  </section>
)}

        {error && <div className="alert error" role="alert">{error}</div>}

        {page === 'products' && (
  <section className="content-section">
    <div className="section-heading">
      <div>
        <p className="eyebrow">CATALOG</p>
        <h2>Products</h2>
      </div>

      <button
        className="outline"
        onClick={loadProducts}
        disabled={isLoading}
      >
        {isLoading ? 'Loading…' : 'Load products'}
      </button>
    </div>

    {/* THANH LỌC CATEGORY */}
    <div className="category-filters">
      <button
        type="button"
        className={`category-filter ${
          selectedCategoryId === '' ? 'active' : ''
        }`}
        onClick={() => filterProductsByCategory('')}
        disabled={categoryFilterLoading || isLoading}
      >
        All products
      </button>

      {categories.map((category) => (
        <button
          type="button"
          key={category.categoryId}
          className={`category-filter ${
            String(selectedCategoryId) === String(category.categoryId)
              ? 'active'
              : ''
          }`}
          onClick={() =>
            filterProductsByCategory(category.categoryId)
          }
          disabled={categoryFilterLoading || isLoading}
        >
          {category.categoryName}
        </button>
      ))}
    </div>

    {/* Giữ nguyên product cards trong khi lọc, tránh giao diện nhấp nháy. */}
    {categoryFilterLoading && <p className="card-note" role="status">Đang lọc sản phẩm...</p>}
    {/* DANH SÁCH SẢN PHẨM */}
    {!productsLoaded && isLoading ? (
      <div className="empty-state">Đang tải sản phẩm...</div>
    ) : products.length === 0 ? (
      <div className="empty-state">
        {token
          ? (productsLoaded ? 'Không có sản phẩm trong danh mục này.' : 'Nhấn Load products để tải sản phẩm.')
          : 'Đăng nhập để tải danh sách sản phẩm.'}
      </div>
    ) : (
      <div className="product-grid">
        {products.map((product) => (
          <article
            className="product-card"
            key={product.productId}
          >
            <div className="product-image">
              {product.productName.slice(0, 1)}
            </div>

            <p className="stock">
              Còn {product.quantity} sản phẩm
            </p>

            <h3>{product.productName}</h3>

            <p>{product.description}</p>

            <div className="price-row">
              <strong>
                {Number(product.specialPrice).toLocaleString('vi-VN')} ₫
              </strong>
              <span>{product.discount}% off</span>
            </div>
          </article>
        ))}
      </div>
    )}
  </section>
)}

        {page === 'login' && (
          <section className="form-wrap"><form className="auth-card" onSubmit={handleLogin}>
            <p className="eyebrow">WELCOME BACK</p><h2>Welcome back!</h2>
              <p className="auth-subtitle">
              Đăng nhập để tiếp tục hành trình chăm sóc da cùng LUMI SKIN.
              </p>
            <label className="field"><span>Email</span><input type="email" required value={loginForm.email} onChange={(event) => setLoginForm({ ...loginForm, email: event.target.value })} /></label>
            <label className="field"><span>Password</span><input type="password" required value={loginForm.password} onChange={(event) => setLoginForm({ ...loginForm, password: event.target.value })} /></label>
            <button className="primary" disabled={isLoading}>{isLoading ? 'Signing in…' : 'Login'}</button>
            <p className="auth-switch">
              Don't have an account?{' '}
              <button
                type="button"
                onClick={() => setPage('register')}
              >
                Register
              </button>
            </p>
          </form></section>
        )}

        {page === 'register' && (
          <section className="form-wrap"><form className="auth-card register-card" onSubmit={handleRegister}>
            <p className="eyebrow">JOIN LUMI SKIN</p>
            <h2>Create your account</h2>
            <p className="auth-subtitle">
              Bắt đầu hành trình chăm sóc làn da cùng LUMI SKIN.
            </p>
            <div className="two-columns">{field('firstName', 'First name')}{field('lastName', 'Last name')}</div>
            <div className="two-columns">{field('mobileNumber', 'Mobile number')}{field('email', 'Email', 'email')}</div>
            {field('password', 'Password', 'password')}
            <h3>Address</h3>
            {field('street', 'Street')}{field('buildingName', 'Building name')}
            <div className="two-columns">{field('city', 'City')}{field('state', 'State')}</div>
            <div className="two-columns">{field('country', 'Country')}{field('pincode', 'Pincode')}</div>
            <button className="primary auth-submit" disabled={isLoading}>{isLoading ? 'Creating account…' : 'Create account'}</button>
            <p className="auth-switch">
              Already have an account?{' '}
              <button
                type="button"
                onClick={() => setPage('login')}
              >
                Login
              </button>
            </p>
          </form></section>
        )}

        {page === 'admin' && (
          <section className="admin-section">
            <div className="section-heading">
              <div><p className="eyebrow">ADMIN AREA</p><h2>Manage store</h2></div>
              <button className="outline" onClick={openAdmin} disabled={isLoading}>{isLoading ? 'Loading…' : 'Refresh'}</button>
            </div>
            <div className="admin-grid">
              <form className="admin-card" onSubmit={handleCreateProduct}>
                <p className="eyebrow">PRODUCT</p><h3>Add product</h3>
                <label className="field">
                <span>Product category</span>

                <select
                  required
                  value={productForm.categoryId}
                  disabled={categoriesLoading || categories.length === 0}
                  onChange={(event) =>
                    setProductForm({
                      ...productForm,
                      categoryId: event.target.value,
                    })
                  }
                >
                  <option value="">
                    {categoriesLoading
                      ? 'Loading categories...'
                      : 'Select a category'}
                  </option>

                  {categories.map((category) => (
                    <option
                      key={category.categoryId}
                      value={category.categoryId}
                    >
                      {category.categoryName}
                    </option>
                  ))}
                </select>
                </label>
                <label className="field"><span>Product name</span><input required minLength="3" value={productForm.productName} onChange={(event) => setProductForm({ ...productForm, productName: event.target.value })} /></label>
                <label className="field"><span>Description</span><input required minLength="6" value={productForm.description} onChange={(event) => setProductForm({ ...productForm, description: event.target.value })} /></label>
                <div className="two-columns">
                  <label className="field"><span>Quantity</span><input required type="number" min="0" value={productForm.quantity} onChange={(event) => setProductForm({ ...productForm, quantity: event.target.value })} /></label>
                    <label className="field"><span>Price (VND)</span><input
                    required
                    type="text"
                    inputMode="numeric"
                    pattern="[1-9][0-9]*"
                    title="Chỉ nhập số nguyên lớn hơn 0, không có dấu chấm hoặc dấu phẩy"
                    placeholder="Ví dụ: 189000"
                    value={productForm.price}
                    onChange={(event) =>
                      setProductForm({
                        ...productForm,
                        price: event.target.value,
                      })
                    }
                  /><small className="price-preview">
                    {productForm.price === ''
                      ? 'Nhập giá không có dấu chấm, ví dụ: 189000'
                      : /^[1-9]\d*$/.test(productForm.price) &&
                          Number.isSafeInteger(Number(productForm.price))
                        ? `Giá sản phẩm: ${Number(productForm.price).toLocaleString('vi-VN')} đ`
                        : 'Giá không hợp lệ. Chỉ nhập số nguyên dương, không có dấu chấm hoặc dấu phẩy.'}
                  </small></label>
                </div>
                <label className="field"><span>Discount (%)</span><input required type="number" min="0" max="100" value={productForm.discount} onChange={(event) => setProductForm({ ...productForm, discount: event.target.value })} /></label>
                <button className="primary" disabled={isLoading}>{isLoading ? 'Saving…' : 'Add product'}</button>
              </form>
              <div className="admin-card users-card">
                <p className="eyebrow">USERS</p><h3>Manage users</h3>
                <p className="card-note">Password hash không được hiển thị ở giao diện.</p>
                <div className="user-list">
                  {adminUsers.map((user) => (
                    <div className="user-row" key={user.userId}>
                      <div><strong>{user.firstName} {user.lastName}</strong><span>{user.email}</span></div>
                      <button className="danger" onClick={() => deleteUser(user.userId, user.email)} disabled={isLoading}>Delete</button>
                    </div>
                  ))}
                  {!isLoading && adminUsers.length === 0 && <p className="card-note">Chưa tải được danh sách user.</p>}
                </div>
              </div>
            </div>
          </section>
        )}
      </main>
    </div>
  )
}
