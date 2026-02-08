import { useEffect, useRef, useState } from 'react'
import { Trash2 } from 'lucide-react'
import ReactMarkdown from 'react-markdown'
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter'
import { oneDark } from 'react-syntax-highlighter/dist/esm/styles/prism'
import { signOut } from 'firebase/auth'
import { auth } from './firebase'
import DeleteConfirmationModal from './components/DeleteConfirmationModal'
import LoginPage from './components/LoginPage'
import { useAuth, getAuthToken } from './hooks/useAuth'

const STORAGE_KEY = 'chatbot-chats'

function createInitialChat() {
  return {
    id: String(Date.now()),
    title: 'New chat',
    messages: [
      {
        from: 'bot',
        text: 'Hi!',
      },
    ],
  }
}

function App() {
  const { user, loading: authLoading } = useAuth()
  
  const [chats, setChats] = useState(() => {
    if (typeof window === 'undefined') return [createInitialChat()]
    try {
      const stored = window.localStorage.getItem(STORAGE_KEY)
      if (!stored) return [createInitialChat()]
      const parsed = JSON.parse(stored)
      return Array.isArray(parsed) && parsed.length > 0 ? parsed : [createInitialChat()]
    } catch {
      return [createInitialChat()]
    }
  })

  const [currentChatId, setCurrentChatId] = useState(() => {
    if (typeof window === 'undefined') return null
    try {
      const stored = window.localStorage.getItem(STORAGE_KEY)
      if (!stored) return null
      const parsed = JSON.parse(stored)
      return Array.isArray(parsed) && parsed[0] ? parsed[0].id : null
    } catch {
      return null
    }
  })

  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [deleteConfirm, setDeleteConfirm] = useState(null)
  const scrollRef = useRef(null)

  // Ensure we always have a current chat selected
  useEffect(() => {
    if (!currentChatId && chats[0]) {
      setCurrentChatId(chats[0].id)
    }
  }, [])

  // Fix titles on load if they are still "New chat" or truncated
  useEffect(() => {
    setChats((prev) => {
      let changed = false
      const next = prev.map((chat) => {
        const firstUserMessage = chat.messages.find((m) => m.from === 'user')
        if (!firstUserMessage) return chat
        const firstText = firstUserMessage.text
        const isNewChatTitle = chat.title === 'New chat'
        const isTruncated =
          firstText.startsWith(chat.title) && chat.title.length < firstText.length
        if (isNewChatTitle || isTruncated) {
          changed = true
          return { ...chat, title: firstText || 'New chat' }
        }
        return chat
      })
      return changed ? next : prev
    })
  }, [])

  // Persist chats to localStorage
  useEffect(() => {
    if (typeof window === 'undefined') return
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(chats))
  }, [chats])

  const currentChat = chats.find((c) => c.id === currentChatId) || chats[0]
  const messages = currentChat ? currentChat.messages : []

  useEffect(() => {
    if (typeof document === 'undefined') return
    const title = currentChat?.title || 'Chatbot'
    document.title = title
  }, [currentChat?.title])

  const sendMessage = async (e) => {
    e.preventDefault()
    if (!input.trim() || loading || !currentChat) return

    const userText = input.trim()
    setInput('')
    const activeChatId = currentChat.id

    const updatedChatsAfterUser = chats.map((chat) => {
      if (chat.id !== currentChat.id) return chat
      const newMessages = [...chat.messages, { from: 'user', text: userText }]
      const newTitle =
        chat.title === 'New chat' && chat.messages.length === 1
          ? userText || 'New chat'
          : chat.title
      return { ...chat, messages: newMessages, title: newTitle }
    })
    setChats(updatedChatsAfterUser)

    try {
      setLoading(true)
      
      // Get auth token
      const token = await getAuthToken()
      
      const res = await fetch('http://localhost:8080/api/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'text/plain',
          'Accept': 'text/event-stream',
          'Authorization': `Bearer ${token}`,
        },
        body: userText,
      })

      if (!res.ok) {
        throw new Error('Network response was not ok')
      }

      const contentType = res.headers.get('content-type') || ''
      if (contentType.includes('text/event-stream') && res.body) {
        setChats((prev) =>
          prev.map((chat) =>
            chat.id === activeChatId
              ? { ...chat, messages: [...chat.messages, { from: 'bot', text: '' }] }
              : chat,
          ),
        )

        const appendBotDelta = (delta) => {
          if (!delta) return
          setChats((prev) =>
            prev.map((chat) => {
              if (chat.id !== activeChatId) return chat
              const updated = [...chat.messages]
              const lastIndex = updated.length - 1
              if (lastIndex < 0 || updated[lastIndex].from !== 'bot') {
                return { ...chat, messages: [...updated, { from: 'bot', text: delta }] }
              }
              updated[lastIndex] = {
                ...updated[lastIndex],
                text: updated[lastIndex].text + delta,
              }
              return { ...chat, messages: updated }
            }),
          )
        }

        const reader = res.body.getReader()
        const decoder = new TextDecoder()
        let buffer = ''
        const decodeSsePayload = (text) =>
          text.replace(/\\n/g, '\n').replace(/\\r/g, '\r')
        while (true) {
          const { value, done } = await reader.read()
          if (done) break
          buffer += decoder.decode(value, { stream: true })
          const parts = buffer.split('\n\n')
          buffer = parts.pop() || ''
          for (const part of parts) {
            const lines = part.split('\n')
            const dataLines = lines
              .filter((line) => line.startsWith('data:'))
              .map((line) => line.slice(5).trimStart())
            if (dataLines.length === 0) continue
            const payload = dataLines.join('\n')
            if (payload === '[DONE]') {
              return
            }
            appendBotDelta(decodeSsePayload(payload))
          }
        }
        return
      }

      const data = await res.json()
      setChats((prev) =>
        prev.map((chat) =>
          chat.id === activeChatId
            ? { ...chat, messages: [...chat.messages, { from: 'bot', text: data.reply }] }
            : chat,
        ),
      )
    } catch (err) {
      setChats((prev) =>
        prev.map((chat) =>
          chat.id === currentChat.id
            ? {
                ...chat,
                messages: [
                  ...chat.messages,
                  { from: 'bot', text: 'Sorry, something went wrong talking to the server.' },
                ],
              }
            : chat,
        ),
      )
    } finally {
      setLoading(false)
    }
  }

  const handleNewChat = () => {
    const newChat = createInitialChat()
    setChats((prev) => [newChat, ...prev])
    setCurrentChatId(newChat.id)
    setInput('')
  }

  const handleDeleteChat = (chatId) => {
    setDeleteConfirm(chatId)
  }

  const confirmDelete = () => {
    if (!deleteConfirm) return
    setChats((prev) => prev.filter((chat) => chat.id !== deleteConfirm))
    if (currentChatId === deleteConfirm) {
      // Switch to first remaining chat or create a new one
      const remaining = chats.filter((chat) => chat.id !== deleteConfirm)
      setCurrentChatId(remaining.length > 0 ? remaining[0].id : null)
    }
    setDeleteConfirm(null)
  }

  const cancelDelete = () => {
    setDeleteConfirm(null)
  }

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }, [messages])

  // Show loading state while checking authentication
  if (authLoading) {
    return (
      <div className="h-screen bg-slate-950 flex items-center justify-center">
        <div className="text-slate-400">Loading...</div>
      </div>
    )
  }

  // Show login page if not authenticated
  if (!user) {
    return <LoginPage />
  }

  return (
    <div className="h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Top header spanning full width */}
      {chats.length > 0 && (
        <header className="border-b border-slate-800 bg-slate-900/90">
          <div className="flex items-center h-full">
            {/* Left side - Sign Out button */}
            <div className="hidden md:flex md:w-64 items-center px-4 md:px-6 py-3 md:py-4 md:border-r border-slate-800">
              <button
                onClick={async () => {
                  try {
                    await signOut(auth);
                  } catch (error) {
                    console.error('Error signing out:', error);
                  }
                }}
                className="px-3 py-1.5 text-sm font-medium text-slate-100 bg-slate-800 hover:bg-indigo-600 border border-slate-700 hover:border-indigo-500 rounded-lg transition-all duration-200"
              >
                Sign Out
              </button>
            </div>
            
            {/* Right side - Chat title and username */}
            <div className="flex-1 flex items-center justify-between px-4 md:px-6 py-3 md:py-4 gap-4">
              <div className="flex-1">
                <h1 className="text-base md:text-lg font-semibold leading-tight">{currentChat?.title || 'Chatbot'}</h1>
                <p className="text-[11px] md:text-xs text-slate-400 leading-tight">
                  Your chats are saved in this browser. Start a new conversation any time.
                </p>
              </div>
              
              <div className="text-right hidden md:block">
                <p className="text-sm font-medium text-slate-100 leading-tight">{user.displayName || 'User'}</p>
                <p className="text-xs text-slate-400 leading-tight">{user.email}</p>
              </div>
              
              <button
                type="button"
                onClick={handleNewChat}
                className="md:hidden rounded-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-medium py-1.5 px-3 transition-colors"
              >
                New
              </button>
            </div>
          </div>
        </header>
      )}
      
      {/* Main content area */}
      <div className="flex-1 flex overflow-hidden">
        {/* Sidebar with chat history */}
        <aside className="hidden md:flex md:flex-col w-64 border-r border-slate-800 bg-slate-950/95">
          <div className="p-3 flex flex-col gap-3 flex-1 overflow-hidden">
            <button
              type="button"
              onClick={handleNewChat}
              className="w-full rounded-full bg-emerald-500 hover:cursor-pointer hover:bg-emerald-400 text-slate-950 text-sm font-medium py-2 px-3 transition-colors"
            >
              + New chat
            </button>
            <div className="flex-1 overflow-y-auto space-y-1 chat-scroll">
            {chats.map((chat) => (
              <div
                key={chat.id}
                className={`relative group flex items-center rounded-lg border ${
                  chat.id === currentChat.id
                    ? 'bg-slate-800 border-slate-600'
                    : 'bg-slate-900/60 border-slate-800 hover:bg-slate-800/80'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setCurrentChatId(chat.id)}
                  className="flex-1 text-left px-3 py-2 text-sm truncate"
                >
                  {chat.title || 'New chat'}
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteChat(chat.id)}
                  className="opacity-100 p-2 group-hover:cursor-pointer rounded-md hover:bg-red-600/20 text-red-400 hover:text-red-300 transition-all"
                  title="Delete chat"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
          </div>
        </aside>

        {/* Main chat area */}
        <div className="flex-1 flex flex-col bg-slate-900/80 overflow-hidden">
          <main className="flex-1 overflow-hidden flex flex-col">
            <div
              ref={scrollRef}
              className={`chat-scroll flex-1 overflow-y-auto px-4 py-3 space-y-2 md:px-6 md:py-4 ${
                chats.length === 0 ? 'flex flex-col items-center justify-center' : ''
              }`}
            >
              {chats.length === 0 ? (
                <div className="text-center text-slate-400">
                  <p className="text-lg font-medium mb-2">No chats yet</p>
                  <p className="text-sm">Start a new chat to begin</p>
                </div>
              ) : (
                messages.map((m, idx) => (
                  <div
                    key={idx}
                    className={`flex ${m.from === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[80%] md:max-w-[70%] rounded-2xl px-3 py-2 text-sm md:text-[0.95rem] leading-relaxed ${
                        m.from === 'user'
                          ? 'bg-indigo-500 text-slate-50 rounded-br-md'
                          : 'bg-slate-900/90 border border-slate-700 text-slate-100 rounded-bl-md'
                      }`}
                    >
                      {m.from === 'user' ? (
                        m.text
                      ) : m.text ? (
                        <ReactMarkdown
                          components={{
                            code({ node, inline, className, children, ...props }) {
                              const match = /language-(\w+)/.exec(className || '')
                              return !inline && match ? (
                                <SyntaxHighlighter
                                  style={oneDark}
                                  language={match[1]}
                                  PreTag="div"
                                  className="rounded-md my-2"
                                  {...props}
                                >
                                  {String(children).replace(/\n$/, '')}
                                </SyntaxHighlighter>
                              ) : (
                                <code className="bg-slate-800 px-1.5 py-0.5 rounded text-xs" {...props}>
                                  {children}
                                </code>
                              )
                            },
                            p({ children }) {
                              return <p className="mb-2 last:mb-0">{children}</p>
                            },
                            ul({ children }) {
                              return <ul className="list-disc ml-4 mb-2">{children}</ul>
                            },
                            ol({ children }) {
                              return <ol className="list-decimal ml-4 mb-2">{children}</ol>
                            },
                          }}
                        >
                          {m.text}
                        </ReactMarkdown>
                      ) : (
                        <div className="flex items-center gap-1">
                          <span
                            className="inline-block w-1.5 h-1.5 bg-slate-300 rounded-full animate-bounce"
                          />
                          <span
                            className="inline-block w-1.5 h-1.5 bg-slate-300 rounded-full animate-bounce"
                            style={{ animationDelay: '120ms' }}
                          />
                          <span
                            className="inline-block w-1.5 h-1.5 bg-slate-300 rounded-full animate-bounce"
                            style={{ animationDelay: '240ms' }}
                          />
                        </div>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>

            {chats.length > 0 && (
              <form
                className="px-4 pb-4 pt-2 md:px-6 md:pb-5 md:pt-3 border-t border-slate-800 flex gap-2"
                onSubmit={sendMessage}
              >
                <input
                  type="text"
                  placeholder="Type a message..."
                  className="flex-1 rounded-full bg-slate-900/80 border border-slate-700 px-4 py-2 text-sm md:text-[0.95rem] text-slate-100 placeholder:text-slate-500 outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/40"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="rounded-full px-4 md:px-5 py-2 text-sm font-medium bg-emerald-500 hover:bg-emerald-400 text-slate-950 disabled:opacity-60 disabled:cursor-default transition-colors"
                >
                  {loading ? 'Sending…' : 'Send'}
                </button>
              </form>
            )}
          </main>
        </div>
      </div>

      <DeleteConfirmationModal
        isOpen={deleteConfirm !== null}
        onCancel={cancelDelete}
        onConfirm={confirmDelete}
        title="Delete Chat?"
        message="Are you sure you want to delete this chat? This action cannot be undone."
        confirmText="Delete"
        cancelText="Cancel"
        variant="danger"
      />
    </div>
  )
}

export default App
