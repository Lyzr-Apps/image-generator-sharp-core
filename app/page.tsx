'use client'

import { useState, useCallback, useRef } from 'react'
import { callAIAgent } from '@/lib/aiAgent'
import { copyToClipboard } from '@/lib/clipboard'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'

import { HiOutlineXMark, HiOutlinePlus, HiOutlineCheck, HiOutlineArrowDown, HiOutlineDocumentDuplicate, HiOutlineArrowPath, HiOutlineChevronLeft, HiOutlineChevronRight, HiOutlineSparkles } from 'react-icons/hi2'
import { CgSpinner } from 'react-icons/cg'

const AGENT_ID = '6989fb02772813afd7525091'
const MAX_CHARS = 500

const STYLES = ['Artistic', 'Photorealistic', 'Illustration', 'Abstract', 'Minimalist'] as const
type StyleType = (typeof STYLES)[number]

interface GeneratedImage {
  url: string
  prompt: string
  style: string
  timestamp: string
  textResponse: string
}

function generateUUID(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0
    const v = c === 'x' ? r : (r & 0x3) | 0x8
    return v.toString(16)
  })
}

function extractImageUrls(rawResponse: string | undefined): string[] {
  if (!rawResponse) return []
  try {
    const parsed = JSON.parse(rawResponse)
    const artifacts1 = parsed?.module_outputs?.artifact_files
    if (Array.isArray(artifacts1) && artifacts1.length > 0) {
      return artifacts1.map((f: any) => f?.url).filter(Boolean)
    }
    const artifacts2 = parsed?.response?.module_outputs?.artifact_files
    if (Array.isArray(artifacts2) && artifacts2.length > 0) {
      return artifacts2.map((f: any) => f?.url).filter(Boolean)
    }
    if (parsed?.image_url) return [parsed.image_url]
    if (parsed?.url) return [parsed.url]
    const resultStr = JSON.stringify(parsed)
    const urlMatches = resultStr.match(/https?:\/\/[^\s"']+\.(?:png|jpg|jpeg|gif|webp|svg)/gi)
    if (urlMatches && urlMatches.length > 0) return urlMatches
  } catch {}
  return []
}

async function handleDownload(imageUrl: string, filename: string) {
  try {
    const response = await fetch(imageUrl)
    const blob = await response.blob()
    const url = window.URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename || 'creative-canvas-image.png'
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    window.URL.revokeObjectURL(url)
  } catch {
    window.open(imageUrl, '_blank')
  }
}

const SAMPLE_HISTORY: GeneratedImage[] = [
  {
    url: 'https://placehold.co/512x512/7c3aed/e9d5ff?text=Mountain+Sunset',
    prompt: 'A serene mountain landscape at sunset with purple clouds and a calm lake reflecting the sky',
    style: 'Photorealistic',
    timestamp: new Date(Date.now() - 3600000).toISOString(),
    textResponse: 'Here is your serene mountain landscape at sunset with purple clouds and a calm lake.',
  },
  {
    url: 'https://placehold.co/512x512/8b5cf6/f3e8ff?text=Abstract+Waves',
    prompt: 'Abstract flowing waves in purple and indigo tones with geometric shapes',
    style: 'Abstract',
    timestamp: new Date(Date.now() - 7200000).toISOString(),
    textResponse: 'Generated abstract flowing waves with purple and indigo tones.',
  },
  {
    url: 'https://placehold.co/512x512/a855f7/faf5ff?text=Cute+Fox',
    prompt: 'A cute fox sitting in a magical forest with glowing mushrooms and fireflies',
    style: 'Illustration',
    timestamp: new Date(Date.now() - 10800000).toISOString(),
    textResponse: 'Here is a cute fox in a magical forest scene with glowing mushrooms.',
  },
  {
    url: 'https://placehold.co/512x512/6d28d9/ede9fe?text=Minimal+Arch',
    prompt: 'Minimalist architectural composition with clean lines and soft shadows',
    style: 'Minimalist',
    timestamp: new Date(Date.now() - 14400000).toISOString(),
    textResponse: 'Created a minimalist architectural composition with clean lines.',
  },
]

function formatTime(ts: string): string {
  try {
    const d = new Date(ts)
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  } catch {
    return ''
  }
}

export default function Home() {
  const [prompt, setPrompt] = useState('')
  const [selectedStyle, setSelectedStyle] = useState<StyleType | ''>('')
  const [isGenerating, setIsGenerating] = useState(false)
  const [generatedImage, setGeneratedImage] = useState<GeneratedImage | null>(null)
  const [history, setHistory] = useState<GeneratedImage[]>([])
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [sessionId] = useState(() => generateUUID())
  const [showSampleData, setShowSampleData] = useState(false)
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null)
  const [copiedPrompt, setCopiedPrompt] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const displayHistory = showSampleData && history.length === 0 ? SAMPLE_HISTORY : history
  const displayImage = showSampleData && !generatedImage ? SAMPLE_HISTORY[0] : generatedImage

  const handleGenerate = useCallback(async () => {
    if (!prompt.trim() || isGenerating) return
    setError(null)
    setIsGenerating(true)
    setActiveAgentId(AGENT_ID)

    const fullPrompt = selectedStyle ? `${prompt}. Style: ${selectedStyle}` : prompt

    try {
      const result = await callAIAgent(fullPrompt, AGENT_ID, {
        session_id: sessionId,
      })

      if (result?.success) {
        const textMessage = result?.response?.message || result?.response?.result?.text || result?.response?.result?.response || ''
        const imageUrls = extractImageUrls(result?.raw_response)

        if (imageUrls.length > 0) {
          const newImage: GeneratedImage = {
            url: imageUrls[0],
            prompt: prompt,
            style: selectedStyle || 'Default',
            timestamp: new Date().toISOString(),
            textResponse: typeof textMessage === 'string' ? textMessage : '',
          }
          setGeneratedImage(newImage)
          setHistory((prev) => [newImage, ...prev])
        } else {
          const newImage: GeneratedImage = {
            url: '',
            prompt: prompt,
            style: selectedStyle || 'Default',
            timestamp: new Date().toISOString(),
            textResponse: typeof textMessage === 'string' ? textMessage : 'Image generated successfully. The image URL was not available in the response.',
          }
          setGeneratedImage(newImage)
          setHistory((prev) => [newImage, ...prev])
        }
      } else {
        setError(result?.response?.message || result?.error || 'Failed to generate image. Please try again.')
      }
    } catch (err) {
      setError('An unexpected error occurred. Please try again.')
    } finally {
      setIsGenerating(false)
      setActiveAgentId(null)
    }
  }, [prompt, selectedStyle, isGenerating, sessionId])

  const handleRegenerate = useCallback(() => {
    if (generatedImage?.prompt) {
      setPrompt(generatedImage.prompt)
      handleGenerate()
    }
  }, [generatedImage, handleGenerate])

  const handleCopyPrompt = useCallback(async () => {
    const textToCopy = generatedImage?.prompt || displayImage?.prompt || ''
    if (textToCopy) {
      await copyToClipboard(textToCopy)
      setCopiedPrompt(true)
      setTimeout(() => setCopiedPrompt(false), 2000)
    }
  }, [generatedImage, displayImage])

  const handleHistoryClick = useCallback((item: GeneratedImage) => {
    setGeneratedImage(item)
    setPrompt(item.prompt)
    setSelectedStyle((item.style as StyleType) || '')
  }, [])

  const handleNewCanvas = useCallback(() => {
    setGeneratedImage(null)
    setPrompt('')
    setSelectedStyle('')
    setError(null)
    textareaRef.current?.focus()
  }, [])

  const handleClear = useCallback(() => {
    setPrompt('')
    textareaRef.current?.focus()
  }, [])

  return (
    <div className="min-h-screen bg-background flex flex-col">
      {/* Header */}
      <header className="border-b border-border bg-card/50 backdrop-blur-sm sticky top-0 z-30">
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-primary flex items-center justify-center shadow-lg shadow-primary/25">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-primary-foreground">
                <path d="M18.37 2.63 14 7l-1.59-1.59a2 2 0 0 0-2.82 0L8 7l9 9 1.59-1.59a2 2 0 0 0 0-2.82L17 10l4.37-4.37a2.12 2.12 0 1 0-3-3Z" />
                <path d="M9 8c-2 3-4 3.5-7 4l8 10c2-1 6-5 6-7" />
                <path d="M14.5 17.5 4.5 15" />
              </svg>
            </div>
            <div>
              <h1 className="text-lg font-bold text-foreground tracking-tight">Creative Canvas AI</h1>
              <p className="text-xs text-muted-foreground hidden sm:block">AI-powered image generation</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <Label htmlFor="sample-toggle" className="text-sm text-muted-foreground cursor-pointer">Sample Data</Label>
              <Switch id="sample-toggle" checked={showSampleData} onCheckedChange={setShowSampleData} />
            </div>
            <Button variant="secondary" size="sm" onClick={handleNewCanvas} className="gap-1.5">
              <HiOutlinePlus className="w-4 h-4" />
              <span className="hidden sm:inline">New Canvas</span>
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1 flex overflow-hidden">
        {/* Main Canvas Area */}
        <main className={`flex-1 flex flex-col overflow-y-auto transition-all duration-300 ${sidebarOpen ? 'mr-0' : ''}`}>
          <div className="max-w-4xl w-full mx-auto px-4 sm:px-6 py-6 flex-1 flex flex-col gap-6">

            {/* Prompt Input Section */}
            <Card className="border-border/60 shadow-sm">
              <CardContent className="pt-5 pb-4 px-5">
                <div className="relative">
                  <Textarea
                    ref={textareaRef}
                    value={prompt}
                    onChange={(e) => {
                      if (e.target.value.length <= MAX_CHARS) {
                        setPrompt(e.target.value)
                      }
                    }}
                    placeholder="Describe your image... (e.g., A serene mountain landscape at sunset with purple clouds)"
                    className="min-h-[100px] resize-none border-border/50 bg-background focus-visible:ring-primary/30 text-base pr-10"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                        e.preventDefault()
                        handleGenerate()
                      }
                    }}
                  />
                  {prompt.length > 0 && (
                    <button onClick={handleClear} className="absolute top-3 right-3 p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors">
                      <HiOutlineXMark className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <div className="flex items-center justify-between mt-3">
                  <span className={`text-xs tabular-nums ${prompt.length > MAX_CHARS * 0.9 ? 'text-destructive' : 'text-muted-foreground'}`}>
                    {prompt.length}/{MAX_CHARS}
                  </span>
                  <span className="text-xs text-muted-foreground hidden sm:block">
                    Press Ctrl+Enter to generate
                  </span>
                </div>
              </CardContent>
            </Card>

            {/* Style Selector */}
            <div className="flex flex-col gap-2">
              <span className="text-sm font-medium text-foreground">Style</span>
              <div className="flex flex-wrap gap-2">
                {STYLES.map((style) => (
                  <button
                    key={style}
                    onClick={() => setSelectedStyle(selectedStyle === style ? '' : style)}
                    className={`px-4 py-2 rounded-full text-sm font-medium transition-all duration-200 border ${selectedStyle === style ? 'bg-primary text-primary-foreground border-primary shadow-md shadow-primary/20' : 'bg-card text-foreground border-border hover:border-primary/40 hover:bg-secondary/60'}`}
                  >
                    {style}
                  </button>
                ))}
              </div>
            </div>

            {/* Generate Button */}
            <Button
              size="lg"
              onClick={handleGenerate}
              disabled={!prompt.trim() || isGenerating}
              className="w-full h-12 text-base font-semibold shadow-lg shadow-primary/20 transition-all duration-200 hover:shadow-xl hover:shadow-primary/30"
            >
              {isGenerating ? (
                <>
                  <CgSpinner className="w-5 h-5 mr-2 animate-spin" />
                  Generating...
                </>
              ) : (
                <>
                  <HiOutlineSparkles className="w-5 h-5 mr-2" />
                  Generate Image
                </>
              )}
            </Button>

            {/* Error Display */}
            {error && (
              <Card className="border-destructive/40 bg-destructive/5">
                <CardContent className="py-3 px-4">
                  <p className="text-sm text-destructive">{error}</p>
                </CardContent>
              </Card>
            )}

            {/* Canvas Display */}
            <Card className="border-border/60 shadow-sm flex-1">
              <CardContent className="p-0 overflow-hidden rounded-lg">
                {isGenerating ? (
                  /* Loading State */
                  <div className="flex flex-col items-center justify-center py-20 px-6 gap-4">
                    <div className="relative">
                      <div className="w-16 h-16 rounded-full border-4 border-muted border-t-primary animate-spin" />
                    </div>
                    <div className="text-center">
                      <p className="text-sm font-medium text-foreground">Creating your image...</p>
                      <p className="text-xs text-muted-foreground mt-1">This may take a moment</p>
                    </div>
                    <div className="w-full max-w-md space-y-3 mt-4">
                      <div className="h-3 bg-muted rounded-full animate-pulse" />
                      <div className="h-3 bg-muted rounded-full animate-pulse w-4/5" />
                      <div className="h-48 bg-muted rounded-lg animate-pulse" />
                    </div>
                  </div>
                ) : displayImage ? (
                  /* Generated Image State */
                  <div className="flex flex-col">
                    {displayImage.url ? (
                      <div className="relative bg-muted/30 flex items-center justify-center">
                        <img
                          src={displayImage.url}
                          alt={displayImage.prompt || 'Generated image'}
                          className="max-w-full max-h-[520px] object-contain"
                        />
                      </div>
                    ) : (
                      <div className="flex flex-col items-center justify-center py-16 px-6 gap-3 bg-muted/20">
                        <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center">
                          <HiOutlineCheck className="w-6 h-6 text-primary" />
                        </div>
                        <p className="text-sm text-foreground font-medium">Image Generated</p>
                      </div>
                    )}
                    {displayImage.textResponse && (
                      <div className="px-5 py-4 border-t border-border/50">
                        <p className="text-sm text-muted-foreground leading-relaxed">{displayImage.textResponse}</p>
                      </div>
                    )}
                    <div className="px-5 py-3 border-t border-border/50 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Badge variant="secondary" className="text-xs">{displayImage.style}</Badge>
                        <span className="text-xs text-muted-foreground">{formatTime(displayImage.timestamp)}</span>
                      </div>
                      <p className="text-xs text-muted-foreground truncate max-w-[200px] sm:max-w-[300px]">{displayImage.prompt}</p>
                    </div>
                  </div>
                ) : (
                  /* Empty State */
                  <div className="flex flex-col items-center justify-center py-24 px-6 gap-4">
                    <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-primary/10 to-accent/10 flex items-center justify-center">
                      <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="text-primary">
                        <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
                        <circle cx="8.5" cy="8.5" r="1.5" />
                        <path d="m21 15-5-5L5 21" />
                      </svg>
                    </div>
                    <div className="text-center max-w-sm">
                      <h3 className="text-lg font-semibold text-foreground mb-1">Your canvas awaits</h3>
                      <p className="text-sm text-muted-foreground leading-relaxed">
                        Describe the image you want to create, pick a style, and let AI bring your vision to life.
                      </p>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Action Bar - only visible when image is displayed */}
            {displayImage && !isGenerating && (
              <div className="flex items-center justify-center gap-2">
                {displayImage.url && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleDownload(displayImage.url, `canvas-${Date.now()}.png`)}
                    className="gap-1.5"
                  >
                    <HiOutlineArrowDown className="w-4 h-4" />
                    Download
                  </Button>
                )}
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleRegenerate}
                  disabled={isGenerating}
                  className="gap-1.5"
                >
                  <HiOutlineArrowPath className="w-4 h-4" />
                  Regenerate
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleCopyPrompt}
                  className="gap-1.5"
                >
                  {copiedPrompt ? <HiOutlineCheck className="w-4 h-4" /> : <HiOutlineDocumentDuplicate className="w-4 h-4" />}
                  {copiedPrompt ? 'Copied' : 'Copy Prompt'}
                </Button>
              </div>
            )}

            {/* Agent Info Section */}
            <Card className="border-border/40 bg-card/60">
              <CardContent className="py-3 px-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className={`w-2 h-2 rounded-full ${activeAgentId ? 'bg-green-500 animate-pulse' : 'bg-muted-foreground/40'}`} />
                    <div>
                      <p className="text-xs font-medium text-foreground">Image Generator Agent</p>
                      <p className="text-[10px] text-muted-foreground">Generates images from text prompts using AI</p>
                    </div>
                  </div>
                  <Badge variant="outline" className="text-[10px] h-5">
                    {activeAgentId ? 'Active' : 'Ready'}
                  </Badge>
                </div>
              </CardContent>
            </Card>
          </div>
        </main>

        {/* Sidebar Toggle Button */}
        <button
          onClick={() => setSidebarOpen(!sidebarOpen)}
          className="fixed right-0 top-1/2 -translate-y-1/2 z-20 bg-card border border-border border-r-0 rounded-l-lg p-1.5 shadow-md hover:bg-secondary transition-colors"
          style={sidebarOpen ? { right: '320px' } : { right: '0px' }}
        >
          {sidebarOpen ? <HiOutlineChevronRight className="w-4 h-4 text-muted-foreground" /> : <HiOutlineChevronLeft className="w-4 h-4 text-muted-foreground" />}
        </button>

        {/* History Sidebar */}
        {sidebarOpen && (
          <aside className="w-80 border-l border-border bg-card/40 flex flex-col shrink-0 overflow-hidden">
            <div className="px-4 py-4 border-b border-border/50 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold text-foreground">History</h2>
                <Badge variant="secondary" className="text-[10px] h-5 min-w-[20px] justify-center">
                  {displayHistory.length}
                </Badge>
              </div>
            </div>
            <ScrollArea className="flex-1">
              <div className="p-3 space-y-2">
                {displayHistory.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
                    <div className="w-12 h-12 rounded-xl bg-muted/60 flex items-center justify-center mb-3">
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="text-muted-foreground">
                        <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
                        <circle cx="8.5" cy="8.5" r="1.5" />
                        <path d="m21 15-5-5L5 21" />
                      </svg>
                    </div>
                    <p className="text-xs text-muted-foreground">No images yet. Generate your first image to see it here.</p>
                  </div>
                ) : (
                  displayHistory.map((item, idx) => (
                    <button
                      key={`${item.timestamp}-${idx}`}
                      onClick={() => handleHistoryClick(item)}
                      className={`w-full text-left rounded-lg border transition-all duration-200 hover:shadow-md overflow-hidden group ${displayImage?.timestamp === item.timestamp && displayImage?.prompt === item.prompt ? 'border-primary/50 bg-primary/5 shadow-sm' : 'border-border/50 bg-background hover:border-primary/30'}`}
                    >
                      {item.url ? (
                        <div className="h-32 w-full bg-muted/40 overflow-hidden">
                          <img
                            src={item.url}
                            alt={item.prompt || 'Generated image'}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                        </div>
                      ) : (
                        <div className="h-20 w-full bg-gradient-to-br from-primary/5 to-accent/5 flex items-center justify-center">
                          <HiOutlineCheck className="w-5 h-5 text-primary/50" />
                        </div>
                      )}
                      <div className="p-3">
                        <p className="text-xs text-foreground line-clamp-2 leading-relaxed">{item.prompt}</p>
                        <div className="flex items-center justify-between mt-2">
                          <Badge variant="secondary" className="text-[10px] h-4 px-1.5">{item.style}</Badge>
                          <span className="text-[10px] text-muted-foreground">{formatTime(item.timestamp)}</span>
                        </div>
                      </div>
                    </button>
                  ))
                )}
              </div>
            </ScrollArea>
          </aside>
        )}
      </div>
    </div>
  )
}
