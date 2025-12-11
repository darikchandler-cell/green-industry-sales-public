'use client';

import { useState, useRef, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Send, Code, Eye, EyeOff, Loader2, Bot, User, History, MessageSquare, Plus, Trash2, Zap } from 'lucide-react';
import { Select } from '@/components/ui/select';
import ReactMarkdown from 'react-markdown';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { vscDarkPlus } from 'react-syntax-highlighter/dist/esm/styles/prism';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  question?: string;
  response?: string;
  sql?: string;
  result?: {
    columns: string[];
    rows: any[];
    rowCount: number;
    executionTime: number;
  };
  error?: string;
  errorType?: 'syntax_error' | 'execution_error';
  timestamp: Date;
}

const SUGGESTED_QUESTIONS = [
  'What is our total revenue this month?',
  'Show me the top 10 customers by revenue',
  'Which products are selling the most?',
  'What is our profit margin?',
  'How many orders did we have last week?',
  'Which store is performing best?',
];

interface Conversation {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messageCount: number;
}

type AIProvider = 'ollama' | 'groq' | 'huggingface' | 'openai' | 'gemini';

interface ProviderInfo {
  id: AIProvider;
  name: string;
  description: string;
  available: boolean;
  error?: string;
}

const PROVIDER_INFO: Record<AIProvider, { name: string; description: string; icon: string }> = {
  ollama: { name: 'Ollama', description: 'Local, Free, Unlimited', icon: '' },
  groq: { name: 'Groq', description: 'Fast, 14.4k/day free', icon: '' },
  huggingface: { name: 'Hugging Face', description: '1k/month free', icon: '' },
  openai: { name: 'OpenAI', description: '$5 free credit', icon: '' },
  gemini: { name: 'Gemini', description: '1.5k/day free', icon: '' },
};

interface AiChatClientProps {
  compact?: boolean;
}

export function AiChatClient({ compact = false }: AiChatClientProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [showSQL, setShowSQL] = useState(false);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [currentConversationId, setCurrentConversationId] = useState<string | null>(null);
  const [isLoadingConversations, setIsLoadingConversations] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [availableProviders, setAvailableProviders] = useState<ProviderInfo[]>([]);
  const [isLoadingProviders, setIsLoadingProviders] = useState(true);
  const [provider, setProvider] = useState<AIProvider>(() => {
    // Load from localStorage or default to ollama
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('ai-chat-provider');
      if (saved && ['ollama', 'groq', 'huggingface', 'openai', 'gemini'].includes(saved)) {
        return saved as AIProvider;
      }
    }
    return 'ollama';
  });
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // Load conversations and available providers on mount
  useEffect(() => {
    loadConversations();
    loadAvailableProviders();
  }, []);

  // Reload providers when provider changes (to update availability)
  useEffect(() => {
    loadAvailableProviders();
  }, [provider]);

  // Save provider preference to localStorage
  useEffect(() => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('ai-chat-provider', provider);
    }
  }, [provider]);

  const loadAvailableProviders = async () => {
    setIsLoadingProviders(true);
    try {
      const response = await fetch('/api/ai/providers');
      if (!response.ok) {
        throw new Error(`Failed to load providers: ${response.statusText}`);
      }
      const data = await response.json();
      if (data.success && data.providers) {
        const providers = data.providers as ProviderInfo[];
        setAvailableProviders(providers);
        
        // Keep user's selected provider - don't auto-switch
        // Only switch if the provider doesn't exist at all (not just unavailable)
        const providerExists = providers.find(p => p.id === provider);
        if (!providerExists) {
          // Provider doesn't exist in the list, switch to first available
          const firstAvailable = providers.find(p => p.available);
          if (firstAvailable) {
            setProvider(firstAvailable.id);
          } else if (providers.length > 0) {
            // If no available providers, use first one anyway (user can try)
            setProvider(providers[0].id);
          }
        }
        // Otherwise, keep the user's selection even if it's not available
      }
    } catch (error) {
      console.error('Error loading providers:', error);
      // On error, only show Ollama as fallback (it's free/open source)
      // Don't show cloud providers without credentials
      setAvailableProviders([
        { id: 'ollama', name: 'Ollama', description: 'Local, Free, Unlimited', available: true },
      ]);
      // If user's provider is ollama, keep it; otherwise switch to ollama
      if (provider !== 'ollama') {
        setProvider('ollama');
      }
    } finally {
      setIsLoadingProviders(false);
    }
  };

  const loadConversations = async () => {
    setIsLoadingConversations(true);
    try {
      const response = await fetch('/api/ai/conversations');
      if (!response.ok) {
        // If tables don't exist, that's okay - just don't show conversations
        if (response.status === 500) {
          console.log('Conversation history not available - run migration to enable');
          setConversations([]);
          return;
        }
        throw new Error(`Failed to load conversations: ${response.statusText}`);
      }
      const data = await response.json();
      if (data.success) {
        setConversations(data.data);
      }
    } catch (error) {
      // Silently fail - conversation history is optional
      console.log('Conversation history not available:', error instanceof Error ? error.message : 'Unknown error');
      setConversations([]);
    } finally {
      setIsLoadingConversations(false);
    }
  };

  const loadConversation = async (conversationId: string) => {
    setIsLoading(true);
    try {
      const response = await fetch(`/api/ai/conversations/${conversationId}`);
      if (!response.ok) {
        throw new Error(`Failed to load conversation: ${response.statusText}`);
      }
      const data = await response.json();
      if (data.success) {
        setMessages(
          data.data.messages.map((msg: any) => ({
            id: msg.id,
            role: msg.role,
            question: msg.question,
            response: msg.response,
            sql: msg.sql,
            result: msg.result,
            error: msg.error,
            timestamp: new Date(msg.timestamp),
          }))
        );
        setCurrentConversationId(conversationId);
        setShowHistory(false);
      }
    } catch (error) {
      console.error('Error loading conversation:', error);
      // Show error but don't break the UI
      alert('Failed to load conversation. It may have been deleted or the migration may not have been run.');
    } finally {
      setIsLoading(false);
    }
  };

  const startNewConversation = () => {
    setMessages([]);
    setCurrentConversationId(null);
    setShowHistory(false);
    inputRef.current?.focus();
  };

  const handleSend = async () => {
    if (!input.trim() || isLoading) return;

    const question = input.trim();
    setInput('');
    setIsLoading(true);

    const userMessage: Message = {
      id: Date.now().toString(),
      role: 'user',
      question,
      timestamp: new Date(),
    };

    setMessages((prev) => [...prev, userMessage]);

    try {
      // Add timeout to prevent hanging
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 60000); // 60 second timeout
      
      const response = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          question,
          conversationId: currentConversationId || undefined,
          provider, // Send selected provider
        }),
        signal: controller.signal,
      });
      
      clearTimeout(timeoutId);

      // Check if response is OK before parsing JSON
      if (!response.ok) {
        let errorMessage = `Server error: ${response.status} ${response.statusText}`;
        let errorSql: string | undefined;
        let errorType: 'syntax_error' | 'execution_error' | undefined;
        try {
          const errorData = await response.json();
          errorMessage = errorData.error || errorData.message || errorMessage;
          errorSql = errorData.sql; // Include SQL from error response
          errorType = errorData.errorType; // Include error type
        } catch {
          // If JSON parsing fails, use the status text
        }
        
        const assistantMessage: Message = {
          id: (Date.now() + 1).toString(),
          role: 'assistant',
          response: 'Sorry, I encountered an error processing your request.',
          error: errorMessage,
          sql: errorSql,
          errorType: errorType,
          timestamp: new Date(),
        };
        setMessages((prev) => [...prev, assistantMessage]);
        return;
      }

      const data = await response.json();

      // If provider not configured, show helpful message
      if (!data.success && data.error && (
        data.error.includes('not configured') || 
        data.error.includes('API key') ||
        data.error.includes('API_KEY')
      )) {
        const assistantMessage: Message = {
          id: (Date.now() + 1).toString(),
          role: 'assistant',
          response: `⚠️ ${PROVIDER_INFO[provider].name} is not configured. ${data.explanation || 'Please set up the API key in your environment variables or switch to another provider.'}`,
          error: data.error,
          timestamp: new Date(),
        };
        setMessages((prev) => [...prev, assistantMessage]);
        return;
      }

      const assistantMessage: Message = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        response: data.success ? data.data.response : data.error,
        sql: data.data.sql || data.sql, // Include SQL even when query fails
        result: data.success ? data.data.result : undefined,
        error: data.success ? undefined : data.error,
        errorType: data.errorType, // Include error type for better handling
        timestamp: new Date(),
      };

      setMessages((prev) => [...prev, assistantMessage]);

      // Update conversation ID if this is a new conversation
      if (data.success && data.data.conversationId && !currentConversationId) {
        setCurrentConversationId(data.data.conversationId);
        // Reload conversations to show the new one
        loadConversations();
      } else if (data.success && data.data.conversationId) {
        // Reload conversations to update the updated_at timestamp
        loadConversations();
      }
    } catch (error) {
      // Handle network errors (fetch failed, connection refused, etc.)
      let errorMessage = 'Unknown error';
      if (error instanceof Error) {
        if (error.name === 'AbortError' || error.message.includes('aborted')) {
          errorMessage = `Request timed out after 60 seconds. The ${PROVIDER_INFO[provider].name} API may be slow or unresponsive. Please try again or switch to another provider.`;
        } else if (error.message.includes('fetch') || error.message.includes('ECONNREFUSED')) {
          errorMessage = 'Network error: Could not connect to the server. Please check your connection and try again.';
        } else {
          errorMessage = error.message;
        }
      }
      
      const errorMessageObj: Message = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        response: 'Sorry, I encountered an error processing your request.',
        error: errorMessage,
        timestamp: new Date(),
      };
      setMessages((prev) => [...prev, errorMessageObj]);
    } finally {
      setIsLoading(false);
      inputRef.current?.focus();
    }
  };

  const handleSuggestedQuestion = (question: string) => {
    setInput(question);
    inputRef.current?.focus();
  };

  return (
    <div className={compact ? 'h-full flex flex-col' : 'space-y-6 h-[calc(100vh-8rem)] flex flex-col'}>
      {!compact && (
        <div>
          <h2 className="text-[24px] font-bold tracking-tight bg-gradient-to-r from-primary to-secondary bg-clip-text text-transparent">
            AI Database Chat
          </h2>
        </div>
      )}

      <div className={compact ? 'flex gap-2 flex-1 overflow-hidden' : 'flex gap-4 flex-1 overflow-hidden'}>
        {/* Conversation History Sidebar */}
        {!compact && (
          <Card className="w-64 flex-shrink-0 flex flex-col overflow-hidden">
          <CardHeader className="flex flex-row items-center justify-between border-b pb-3">
            <CardTitle className="text-sm">Conversations</CardTitle>
            <div className="flex gap-1">
              <Button
                variant="ghost"
                size="sm"
                onClick={startNewConversation}
                className="h-7 w-7 p-0"
                title="New Conversation"
              >
                <Plus className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={loadConversations}
                className="h-7 w-7 p-0"
                title="Refresh"
                disabled={isLoadingConversations}
              >
                <Loader2 className={`h-4 w-4 ${isLoadingConversations ? 'animate-spin' : ''}`} />
              </Button>
            </div>
          </CardHeader>
          <CardContent className="flex-1 overflow-y-auto p-0 scrollbar-thin scrollbar-track-transparent scrollbar-thumb-border hover:scrollbar-thumb-muted-foreground/50">
            {isLoadingConversations ? (
              <div className="p-4 space-y-2">
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
              </div>
            ) : conversations.length === 0 ? (
              <div className="p-4 text-center text-sm text-muted-foreground">
                <MessageSquare className="h-8 w-8 mx-auto mb-2 opacity-50" />
                <p>No conversations yet</p>
                <p className="text-xs mt-1">Start chatting to create one</p>
              </div>
            ) : (
              <div className="p-2 space-y-1">
                {conversations.map((conv) => (
                  <button
                    key={conv.id}
                    onClick={() => loadConversation(conv.id)}
                    className={`w-full text-left p-3 rounded-lg transition-colors ${
                      currentConversationId === conv.id
                        ? 'bg-primary text-primary-foreground'
                        : 'hover:bg-muted'
                    }`}
                  >
                    <div className="font-medium text-sm truncate">{conv.title}</div>
                    <div className={`text-xs mt-1 ${
                      currentConversationId === conv.id
                        ? 'text-primary-foreground/80'
                        : 'text-muted-foreground'
                    }`}>
                      {conv.messageCount} message{conv.messageCount !== 1 ? 's' : ''}
                    </div>
                    <div className={`text-xs mt-1 ${
                      currentConversationId === conv.id
                        ? 'text-primary-foreground/60'
                        : 'text-muted-foreground/60'
                    }`}>
                      {new Date(conv.updatedAt).toLocaleDateString()}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
        )}

        {/* Main Chat Area */}
        <Card className="flex-1 flex flex-col overflow-hidden">
        <CardContent className="flex-1 flex flex-col p-0 overflow-hidden">
          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4 scrollbar-thin scrollbar-track-transparent scrollbar-thumb-border hover:scrollbar-thumb-muted-foreground/50">
            {messages.length === 0 && (
              <div className="text-center py-8 px-4">
                <div className="w-16 h-16 mx-auto mb-4 rounded-md bg-gradient-to-br from-primary/20 to-secondary/20 flex items-center justify-center">
                  <Bot className="h-8 w-8 text-primary" />
                </div>
                <h3 className="text-lg font-semibold mb-2 bg-gradient-to-r from-primary to-secondary bg-clip-text text-transparent">
                  How can I help you?
                </h3>
                <p className="text-muted-foreground text-sm mb-6 max-w-sm mx-auto">
                  Ask me anything about your sales data, revenue, customers, or inventory.
                </p>
                <div className="space-y-3">
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Quick questions</p>
                  <div className="flex flex-wrap gap-2 justify-center max-w-md mx-auto">
                    {SUGGESTED_QUESTIONS.map((q) => (
                      <Button
                        key={q}
                        variant="outline"
                        size="sm"
                        onClick={() => handleSuggestedQuestion(q)}
                        className="text-xs hover:bg-primary/10 hover:text-primary hover:border-primary/30 transition-colors"
                      >
                        {q}
                      </Button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {messages.map((message) => (
              <div
                key={message.id}
                className={`flex gap-3 ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                {message.role === 'assistant' && (
                  <div className="w-8 h-8 rounded-full bg-gradient-to-br from-primary/20 to-secondary/20 flex items-center justify-center flex-shrink-0">
                    <Bot className="h-4 w-4 text-primary" />
                  </div>
                )}
                <div
                  className={`max-w-[80%] rounded-lg p-4 ${
                    message.role === 'user'
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-muted'
                  }`}
                >
                  {message.role === 'user' ? (
                    <p className="text-sm">{message.question}</p>
                  ) : (
                    <div className="space-y-3">
                      {message.error ? (
                        <div className="space-y-3">
                          <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-3">
                            <div className="text-red-700 dark:text-red-400 text-sm font-medium mb-1">
                              Error
                            </div>
                            <div className="text-red-600 dark:text-red-300 text-sm">{message.error}</div>
                            {message.errorType === 'syntax_error' && (
                              <div className="mt-2 text-xs text-red-600 dark:text-red-400">
                                <p className="font-medium mb-1">Suggestions:</p>
                                <ul className="list-disc list-inside space-y-0.5">
                                  <li>Try rephrasing your question</li>
                                  <li>Switch to a different AI provider (use the dropdown below)</li>
                                  <li>Break down complex questions into simpler ones</li>
                                </ul>
                              </div>
                            )}
                            {message.errorType === 'execution_error' && (
                              <div className="mt-2 text-xs text-red-600 dark:text-red-400">
                                <p className="font-medium mb-1">Suggestions:</p>
                                <ul className="list-disc list-inside space-y-0.5">
                                  <li>Try simplifying your question</li>
                                  <li>Add date filters to narrow the query scope</li>
                                  <li>Check if the database is experiencing issues</li>
                                </ul>
                              </div>
                            )}
                          </div>
                          {message.sql && (
                            <div className="mt-2">
                              <div className="flex items-center gap-2 mb-2">
                                <Code className="h-4 w-4 text-muted-foreground" />
                                <span className="text-xs font-medium text-muted-foreground">
                                  Generated SQL (for debugging)
                                </span>
                              </div>
                              <SyntaxHighlighter
                                language="sql"
                                style={vscDarkPlus}
                                customStyle={{
                                  borderRadius: '0.5rem',
                                  fontSize: '0.75rem',
                                  padding: '1rem',
                                }}
                              >
                                {message.sql}
                              </SyntaxHighlighter>
                            </div>
                          )}
                        </div>
                      ) : (
                        <>
                          {message.response && (
                            <div className="text-sm">
                              <ReactMarkdown>{message.response}</ReactMarkdown>
                            </div>
                          )}
                          {message.sql && showSQL && (
                            <div className="mt-2">
                              <div className="flex items-center gap-2 mb-2">
                                <Code className="h-4 w-4 text-muted-foreground" />
                                <span className="text-xs font-medium text-muted-foreground">Generated SQL</span>
                              </div>
                              <SyntaxHighlighter
                                language="sql"
                                style={vscDarkPlus}
                                customStyle={{
                                  borderRadius: '0.5rem',
                                  fontSize: '0.75rem',
                                  padding: '1rem',
                                }}
                              >
                                {message.sql}
                              </SyntaxHighlighter>
                            </div>
                          )}
                          {message.result && message.result.rowCount > 0 && (
                            <div className="mt-2">
                              <div className="text-xs text-muted-foreground mb-2">
                                {message.result.rowCount} row{message.result.rowCount !== 1 ? 's' : ''} in {message.result.executionTime}ms
                              </div>
                              <div className="overflow-x-auto">
                                <table className="w-full text-xs border-collapse">
                                  <thead>
                                    <tr className="border-b">
                                      {message.result.columns.map((col) => (
                                        <th key={col} className="text-left p-2 font-semibold">
                                          {col}
                                        </th>
                                      ))}
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {message.result.rows.slice(0, 10).map((row, idx) => (
                                      <tr key={idx} className="border-b">
                                        {message.result!.columns.map((col) => (
                                          <td key={col} className="p-2">
                                            {row[col] !== null && row[col] !== undefined
                                              ? String(row[col])
                                              : '—'}
                                          </td>
                                        ))}
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                                {message.result.rows.length > 10 && (
                                  <div className="text-xs text-muted-foreground mt-2 text-center">
                                    Showing first 10 of {message.result.rows.length} rows
                                  </div>
                                )}
                              </div>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  )}
                </div>
                {message.role === 'user' && (
                  <div className="w-8 h-8 rounded-full bg-gradient-to-r from-primary to-secondary flex items-center justify-center flex-shrink-0 shadow-sm">
                    <User className="h-4 w-4 text-primary-foreground" />
                  </div>
                )}
              </div>
            ))}

            {isLoading && (
              <div className="flex gap-3 justify-start">
                <div className="w-8 h-8 rounded-full bg-gradient-to-br from-primary/20 to-secondary/20 flex items-center justify-center animate-pulse">
                  <Bot className="h-4 w-4 text-primary" />
                </div>
                <div className="bg-muted rounded-md p-4">
                  <div className="flex items-center gap-2">
                    <Loader2 className="h-4 w-4 animate-spin text-primary" />
                    <span className="text-sm text-muted-foreground">Thinking...</span>
                  </div>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Input */}
          <div className="border-t">
            <div className="p-4 pb-2">
              <div className="flex gap-2">
                <Input
                  ref={inputRef}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSend();
                    }
                  }}
                  placeholder="Ask a question about your sales data..."
                  disabled={isLoading}
                  className="flex-1"
                />
                <Button
                  onClick={handleSend}
                  disabled={!input.trim() || isLoading}
                  size="default"
                >
                  {isLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                </Button>
              </div>
            </div>
            
            {/* Options at bottom - Clean styling */}
            <div className="px-4 pb-3 pt-2 border-t border-border/50 bg-card">
              <div className="flex items-center justify-center gap-3 text-xs">
                {/* AI Provider Selector */}
                {isLoadingProviders ? (
                  <div className="flex items-center gap-1.5 text-muted-foreground">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    <span>Loading providers...</span>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center gap-1.5">
                      <Zap className="h-3 w-3 text-muted-foreground" />
                      <Select
                        value={provider}
                        onChange={(e) => setProvider(e.target.value as AIProvider)}
                        className="h-7 text-xs border-0 bg-transparent text-muted-foreground hover:text-foreground focus:ring-0"
                        title="Select AI Provider"
                      >
                        {availableProviders.length > 0 ? (
                          availableProviders
                            .filter((p) => p.available)
                            .map((providerInfo) => (
                              <option key={providerInfo.id} value={providerInfo.id}>
                                {PROVIDER_INFO[providerInfo.id].name}
                              </option>
                            ))
                        ) : (
                          <option value="" disabled>
                            No providers available
                          </option>
                        )}
                      </Select>
                    </div>
                    <span className="text-muted-foreground">•</span>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setShowSQL(!showSQL)}
                      className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
                    >
                      {showSQL ? <EyeOff className="h-3 w-3 mr-1" /> : <Eye className="h-3 w-3 mr-1" />}
                      {showSQL ? 'Hide' : 'Show'} SQL
                    </Button>
                  </>
                )}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
      </div>
    </div>
  );
}

