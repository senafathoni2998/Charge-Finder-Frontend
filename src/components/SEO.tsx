import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router'

interface SEOProps {
  title?: string
  noIndex?: boolean
}

const SITE_URL = 'https://chargefinder.senafathoni.dev'
const OG_IMAGE = `${SITE_URL}/og-image.png`

const setMetaTag = (name: string, content: string, isProperty = false) => {
  const attr = isProperty ? 'property' : 'name'
  let element = document.querySelector(`meta[${attr}="${name}"]`)
  if (!element) {
    element = document.createElement('meta')
    element.setAttribute(attr, name)
    document.head.appendChild(element)
  }
  element.setAttribute('content', content)
}

const setCanonical = (url: string) => {
  let element = document.querySelector('link[rel="canonical"]')
  if (!element) {
    element = document.createElement('link')
    element.setAttribute('rel', 'canonical')
    document.head.appendChild(element)
  }
  element.setAttribute('href', url)
}

/**
 * Keeps the document's title and meta tags in step with the page and the language.
 *
 * Whatever is around a page has one of these, and so can the page itself: of two at the
 * same time, the last one in the tree counts.
 */
export function SEO({ title, noIndex = false }: SEOProps) {
  const { t, i18n } = useTranslation('seo')
  const { pathname } = useLocation()
  const lang = i18n.language?.startsWith('id') ? 'id' : 'en'

  useEffect(() => {
    const resolvedTitle = title ? `${title} | ${t('titleSuffix')}` : t('title')
    const description = t('description')
    const url = SITE_URL + pathname

    document.title = resolvedTitle
    setCanonical(url)

    // Primary
    setMetaTag('description', description)
    setMetaTag('keywords', t('keywords'))
    setMetaTag('language', lang === 'id' ? 'Indonesian' : 'English')

    // Open Graph
    setMetaTag('og:title', resolvedTitle, true)
    setMetaTag('og:description', description, true)
    setMetaTag('og:image', OG_IMAGE, true)
    setMetaTag('og:url', url, true)
    setMetaTag('og:locale', lang === 'id' ? 'id_ID' : 'en_US', true)

    // Twitter
    setMetaTag('twitter:title', resolvedTitle, true)
    setMetaTag('twitter:description', description, true)
    setMetaTag('twitter:image', OG_IMAGE, true)

    // No index
    setMetaTag('robots', noIndex ? 'noindex, nofollow' : 'index, follow')
  }, [t, lang, title, pathname, noIndex])

  return null
  // This component doesn't render anything - it only manages document head
}
