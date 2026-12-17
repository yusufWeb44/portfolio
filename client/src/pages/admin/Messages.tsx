import { useEffect, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { Loader2, Mail, MailOpen, Trash2, Search, ArrowLeft } from 'lucide-react';
import api from '../../services/api';
import { Input } from '../../components/ui/Input';
import { useLanguage } from '../../contexts/LanguageContext';

interface Message {
  id: string;
  name: string;
  email: string;
  subject: string;
  content: string;
  isRead: boolean;
  createdAt: string;
}

// Secure mailto URL sanitizer: prevents protocol injection attacks
const safeMailtoHref = (email: string): string => {
  const clean = email.trim();
  if (/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(clean)) {
    return `mailto:${clean}`;
  }
  return '#';
};

const Messages = () => {
  const { currentLang, currentDirection } = useLanguage();
  const isAr = currentLang === 'ar';
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'unread'>('all');
  const [selectedMessage, setSelectedMessage] = useState<Message | null>(null);

  useEffect(() => {
    const fetchMessages = async () => {
      try {
        const res = await api.get('/messages');
        setMessages(res.data.data);
      } catch (error) {
        console.error(error);
      } finally {
        setLoading(false);
      }
    };
    fetchMessages();
  }, []);

  const handleToggleRead = async (message: Message) => {
    try {
      const updated = { ...message, isRead: !message.isRead };
      await api.put(`/messages/${message.id}`, { isRead: updated.isRead });
      setMessages(messages.map(m => m.id === message.id ? updated : m));
      if (selectedMessage?.id === message.id) {
        setSelectedMessage(updated);
      }
    } catch (error) {
      console.error(error);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm(isAr ? 'هل أنت متأكد من رغبتك في حذف هذه الرسالة نهائياً؟' : 'Delete this message?')) return;
    try {
      await api.delete(`/messages/${id}`);
      setMessages(messages.filter(m => m.id !== id));
      if (selectedMessage?.id === id) {
        setSelectedMessage(null);
      }
    } catch (error) {
      console.error(error);
    }
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const unreadCount = messages.filter((m) => !m.isRead).length;

  const filteredMessages = messages.filter((m) => {
    if (filterStatus === 'unread' && m.isRead) return false;
    if (!normalizedQuery) return true;
    return (
      m.name.toLowerCase().includes(normalizedQuery) ||
      m.subject.toLowerCase().includes(normalizedQuery) ||
      m.email.toLowerCase().includes(normalizedQuery) ||
      m.content.toLowerCase().includes(normalizedQuery)
    );
  });

  return (
    <div className="relative min-h-[80vh] flex flex-col" dir={currentDirection}>
      <Helmet>
        <title>{isAr ? 'صندوق الرسائل والوارد | لوحة التحكم' : 'Messages | Admin Dashboard'}</title>
      </Helmet>

      <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">
            {isAr ? 'رسائل واستفسارات التواصل' : 'Messages'}
          </h1>
          <p className="text-muted-foreground text-sm">
            {isAr ? 'صندوق الوارد والاستفسارات الواردة من نموذج التواصل في الموقع.' : 'Inbox and inquiries from the contact form.'}
          </p>
        </div>
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full sm:w-auto">
          <div className="inline-flex rounded-lg border border-border bg-card p-0.5 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setFilterStatus('all')}
              className={`px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                filterStatus === 'all'
                  ? 'bg-muted text-foreground'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {isAr ? `الكل (${messages.length})` : `All (${messages.length})`}
            </button>
            <button
              type="button"
              onClick={() => setFilterStatus('unread')}
              className={`px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                filterStatus === 'unread'
                  ? 'bg-muted text-foreground'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {isAr ? `غير مقروءة (${unreadCount})` : `Unread (${unreadCount})`}
            </button>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className={`absolute ${isAr ? 'right-3' : 'left-3'} top-1/2 -translate-y-1/2 text-muted-foreground w-4 h-4`} />
            <Input 
              placeholder={isAr ? 'بحث في الرسائل...' : 'Search messages...'} 
              className={`${isAr ? 'pr-9' : 'pl-9'} bg-card border-border h-9`}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        </div>
      </div>

      {loading ? (
        <div className="flex-1 flex items-center justify-center">
          <Loader2 className="animate-spin text-muted-foreground w-8 h-8" />
        </div>
      ) : (
        <div className="flex-1 flex flex-col lg:flex-row gap-6 bg-card border border-border rounded-xl overflow-hidden h-[calc(100vh-200px)] min-h-[500px]">
          
          {/* Inbox List */}
          <div className={`${selectedMessage ? 'hidden lg:flex' : 'flex'} w-full lg:w-1/3 ${isAr ? 'border-l' : 'border-r'} border-border overflow-y-auto bg-background/50 flex-col`}>
            {filteredMessages.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-muted-foreground">
                <MailOpen size={48} className="mb-4 opacity-20" />
                <p>{isAr ? 'لا توجد رسائل مطابقة.' : 'No messages found.'}</p>
              </div>
            ) : (
              filteredMessages.map(msg => (
                <button
                  key={msg.id}
                  onClick={() => {
                    setSelectedMessage(msg);
                    if (!msg.isRead) handleToggleRead(msg);
                  }}
                  className={`flex flex-col items-start p-4 border-b border-border text-left transition-colors ${selectedMessage?.id === msg.id ? 'bg-muted' : 'hover:bg-muted/50'} ${!msg.isRead ? 'bg-blue-500/5 dark:bg-blue-500/10' : ''}`}
                >
                  <div className="flex justify-between w-full mb-1">
                    <span className={`text-sm truncate ${!msg.isRead ? 'font-bold text-foreground' : 'font-medium text-foreground/80'}`}>
                      {msg.name}
                    </span>
                    <span className={`text-xs text-muted-foreground whitespace-nowrap ${isAr ? 'mr-2' : 'ml-2'}`}>
                      {new Date(msg.createdAt).toLocaleDateString(isAr ? 'ar-EG' : 'en-US')}
                    </span>
                  </div>
                  <span className={`text-sm truncate w-full mb-1 ${!msg.isRead ? 'font-semibold text-foreground' : 'text-foreground/70'}`}>
                    {msg.subject}
                  </span>
                  <span className="text-xs text-muted-foreground line-clamp-1 w-full">
                    {msg.content}
                  </span>
                </button>
              ))
            )}
          </div>

          {/* Message Reader */}
          <div className={`${selectedMessage ? 'flex' : 'hidden lg:flex'} flex-1 flex-col overflow-y-auto`}>
            {selectedMessage ? (
              <div className="flex flex-col h-full animate-in fade-in duration-300">
                <div className="p-4 sm:p-6 border-b border-border flex flex-col gap-3 bg-background/30">
                  <div className="lg:hidden">
                    <button
                      type="button"
                      onClick={() => setSelectedMessage(null)}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                    >
                      <ArrowLeft size={14} strokeWidth={1.5} className="rtl:rotate-180" />
                      <span>{isAr ? 'العودة لصندوق الوارد' : 'Back to Inbox'}</span>
                    </button>
                  </div>
                  <div className="flex justify-between items-start gap-4">
                    <div className="min-w-0">
                      <h2 className="text-xl sm:text-2xl font-bold tracking-tight mb-2">{selectedMessage.subject}</h2>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
                        <span className="font-medium text-foreground">{selectedMessage.name}</span>
                        <span>&lt;<a href={safeMailtoHref(selectedMessage.email)} className="hover:underline">{selectedMessage.email}</a>&gt;</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button 
                        type="button"
                        title={selectedMessage.isRead ? (isAr ? 'تحديد كغير مقروء' : 'Mark as unread') : (isAr ? 'تحديد كمقروء' : 'Mark as read')}
                        onClick={() => handleToggleRead(selectedMessage)}
                        className="p-2 text-muted-foreground hover:bg-muted rounded-md transition-colors cursor-pointer"
                      >
                        {selectedMessage.isRead ? <Mail size={16} strokeWidth={1.5} /> : <MailOpen size={16} strokeWidth={1.5} />}
                      </button>
                      <button 
                        type="button"
                        title={isAr ? 'حذف الرسالة' : 'Delete message'}
                        onClick={() => handleDelete(selectedMessage.id)}
                        className="p-2 text-muted-foreground hover:bg-destructive/10 hover:text-destructive rounded-md transition-colors cursor-pointer"
                      >
                        <Trash2 size={16} strokeWidth={1.5} />
                      </button>
                    </div>
                  </div>
                </div>
                <div className="p-8 flex-1">
                  <div className="prose prose-sm dark:prose-invert max-w-none whitespace-pre-wrap leading-relaxed text-foreground/80">
                    {selectedMessage.content}
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-muted-foreground">
                <Mail size={48} className="mb-4 opacity-20" />
                <p>{isAr ? 'اختر رسالة من القائمة الجانبية لقراءتها.' : 'Select a message to read.'}</p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default Messages;
