import './shared/theme.css'
// The words (D62) are ready before anything renders.
import './shared/i18n/setup'
import { startLanguageSync } from './shared/i18n/language'
import React from 'react'
import ReactDOM from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import App from './app/App'
import '@xyflow/react/dist/style.css'
import './app/styles.css'

const client = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, staleTime: 30_000, refetchOnWindowFocus: false },
  },
})
// Another tab choosing a language is followed for the page's whole life.
startLanguageSync()
ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <QueryClientProvider client={client}>
      <App />
    </QueryClientProvider>
  </React.StrictMode>,
)
