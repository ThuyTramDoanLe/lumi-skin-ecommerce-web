import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './AppLumi.jsx'
import './lumi.css'
import './lumi-overrides.css'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
