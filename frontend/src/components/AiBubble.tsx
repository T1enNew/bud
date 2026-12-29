import { AiBrandMark } from '@/components/AiBrandMark';
import { AiProductLinks } from '@/components/AiProductLinks';
/**
 * The assistant, reachable from wherever the reader already is.
 *
 * It used to be a page you had to navigate to, which meant leaving whatever
 * raised the question — the kit you were comparing, the workshop you were
 * about to book. A question asked in front of the thing it is about is a
 * better question, and the answer arrives without losing your place.
 *
 * It stays out of the way on two screens: /ai, which is this same conversation
 * at full size, and a plant's dashboard, where Plant Buddy is already sitting
 * in the sidebar and a second assistant would only be confusing.
 */

import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { useCart } from '@/contexts/CartContext';
import { loginHref } from '@/services/auth-nav';
import { BudIcon } from '@/components/icons/BudIcon';
import { useAiChat } from '@/contexts/AiChatContext';
import { renderMarkup } from '@/services/ai-markup';
import './AiBubble.css';

/** Openers for someone who has not thought of a question yet. */
const PROMPTS = [
  'Kit nào hợp với bé 6 tuổi?',
  'Lịch workshop sắp tới?',
  'Cách gieo hạt đúng cách',
  'Kit có an toàn cho bé 4 tuổi?',
];

/** Screens that already have an assistant of their own. */
function hiddenOn(pathname: string) {
  return pathname === '/ai' || pathname.startsWith('/plant/');
}

/** Screens where the customer is already inside the cart/checkout flow. */
function hideCartOn(pathname: string) {
  return pathname === '/cart' || pathname === '/checkout' || pathname === '/payment';
}

const NUDGE_KEY = 'bud.ai-nudge-seen';

export function AiBubble() {
  const { pathname } = useLocation();
  const { isLoggedIn } = useAuth();
  const { count: cartCount } = useCart();
  const { messages, typing, locked, send, clear } = useAiChat();

  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [nudge, setNudge] = useState(false);
  const [cartBump, setCartBump] = useState(0);
  const [cartHint, setCartHint] = useState(false);
  const prevCartCount = useRef(cartCount);
  const thread = useRef<HTMLDivElement>(null);

  // Highlight the floating cart right above the AI icon whenever the customer
  // adds an item so it is unmistakable without scrolling back to the header.
  useEffect(() => {
    const prev = prevCartCount.current;
    prevCartCount.current = cartCount;
    if (cartCount > prev) {
      setCartBump((n) => n + 1);
      setCartHint(true);
      const id = setTimeout(() => setCartHint(false), 2800);
      return () => clearTimeout(id);
    }
    if (cartCount === 0) {
      setCartHint(false);
    }
  }, [cartCount]);

  // A one-off hello, so the button is not just an unexplained circle. Browser
  // storage can throw or come back empty, and the greeting is not worth a
  // broken page either way.
  useEffect(() => {
    let seen = true;
    try {
      seen = localStorage.getItem(NUDGE_KEY) === '1';
    } catch {
      seen = true;
    }
    if (seen) return;
    const id = setTimeout(() => setNudge(true), 2500);
    return () => clearTimeout(id);
  }, []);

  // The hello says its piece and goes: on a phone it sits over the page, and
  // left there it covered whatever the visitor came to read.
  useEffect(() => {
    if (!nudge) return;
    const id = setTimeout(dismissNudge, 9000);
    return () => clearTimeout(id);
  }, [nudge]);

  function dismissNudge() {
    setNudge(false);
    try {
      localStorage.setItem(NUDGE_KEY, '1');
    } catch {
      /* A greeting that cannot be remembered is not worth reporting. */
    }
  }

  useEffect(() => {
    const el = thread.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, typing, open]);

  // Escape closes it, the way every other panel on the web does.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  if (hiddenOn(pathname)) return null;

  function ask(text: string) {
    if (!text.trim() || typing) return;
    setInput('');
    void send(text);
  }

  function launch() {
    dismissNudge();
    setOpen((v) => !v);
  }

  const showFloatingCart = !open && cartCount > 0 && !hideCartOn(pathname);

  return (
    <div className={`aib${open ? ' aib-open' : ''}`}>
      {nudge && !open && !cartHint && (
        <div className="aib-nudge">
          <button
            className="aib-nudge-x"
            aria-label="Bỏ qua"
            onClick={(e) => {
              e.stopPropagation();
              dismissNudge();
            }}
          >
            <BudIcon name="close" size={13} />
          </button>
          <strong>Chào bạn!</strong>
          <span>Mình là trợ lý Bud. Có gì thắc mắc cứ hỏi mình nhé.</span>
        </div>
      )}

      {open && (
        <div className="aib-panel" role="dialog" aria-label="Trợ lý Bud">
          <header className="aib-head">
            <span className="aib-avatar">
              <AiBrandMark size={22} />
            </span>
            <div className="aib-who">
              <strong>Trợ lý Bud</strong>
              <span className={`aib-status${typing ? ' busy' : ''}`}>
                <i />
                {typing ? 'đang trả lời…' : 'luôn sẵn sàng'}
              </span>
            </div>

            {messages.length > 0 && (
              <button className="aib-icon-btn" title="Xoá cuộc trò chuyện" onClick={clear}>
                <BudIcon name="trash" size={16} />
              </button>
            )}
            <Link
              className="aib-icon-btn"
              to="/ai"
              title="Mở toàn màn hình"
              aria-label="Mở toàn màn hình"
              onClick={() => setOpen(false)}
            >
              <BudIcon name="arrow-right" size={17} />
            </Link>
            <button className="aib-icon-btn" title="Đóng" onClick={() => setOpen(false)}>
              <BudIcon name="close" size={17} />
            </button>
          </header>

          <div className="aib-thread" ref={thread}>
            {messages.length === 0 && !typing && (
              <div className="aib-empty">
                <span className="aib-empty-icon">
                  <AiBrandMark size={28} />
                </span>
                <p>
                  Hỏi mình về <b>kit trồng cây</b>, cách chăm cây, thiết bị IoT hay lịch workshop
                  nhé!
                </p>

                {isLoggedIn && !locked && (
                  <div className="aib-quick">
                    {PROMPTS.map((p) => (
                      <button key={p} disabled={typing} onClick={() => ask(p)}>
                        {p}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {messages.map((m, i) => (
              <div className={`aib-msg aib-msg-${m.role}`} key={i}>
                {m.role === 'ai' && (
                  <span className="aib-msg-avatar">
                    <AiBrandMark size={15} />
                  </span>
                )}
                <div className="aib-bubble">
                  {m.imageUrl && <img src={m.imageUrl} alt="" />}
                  <p dangerouslySetInnerHTML={{ __html: renderMarkup(m.text) }} />
                  {m.role === 'ai' && <AiProductLinks products={m.products} />}
                  <time>{m.time}</time>
                </div>
              </div>
            ))}

            {typing && (
              <div className="aib-msg aib-msg-ai">
                <span className="aib-msg-avatar">
                  <AiBrandMark size={15} />
                </span>
                <div className="aib-bubble aib-typing" aria-label="Đang trả lời">
                  <i />
                  <i />
                  <i />
                </div>
              </div>
            )}
          </div>

          {/* Asking costs a sign-in, so say so here rather than letting the
              question be typed, sent, and refused by the server. */}
          {!isLoggedIn ? (
            <div className="aib-locked">
              <p>Đăng nhập để trò chuyện với trợ lý Bud nhé.</p>
              <a className="btn btn-primary btn-sm" href={loginHref()}>
                Đăng nhập
              </a>
            </div>
          ) : locked ? (
            <div className="aib-locked">
              <p>Trợ lý AI cần mã kích hoạt.</p>
              <Link className="btn btn-primary btn-sm" to="/my-plants" onClick={() => setOpen(false)}>
                Nhập mã
              </Link>
            </div>
          ) : (
            <div className="aib-foot">
              <div className="aib-input">
                <input
                  className="form-input"
                  placeholder="Nhập câu hỏi…"
                  maxLength={500}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') ask(input);
                  }}
                />
                <button
                  aria-label="Gửi câu hỏi"
                  disabled={typing || !input.trim()}
                  onClick={() => ask(input)}
                >
                  <BudIcon name="arrow-right" size={18} />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {showFloatingCart && (
        <div className="aib-cart-wrap">
          {cartHint && (
            <Link to="/cart" className="aib-cart-hint" key={`hint-${cartBump}`}>
              Đã thêm · Xem giỏ hàng
            </Link>
          )}
          <Link
            to="/cart"
            key={cartBump > 0 ? `cart-${cartBump}` : 'cart-static'}
            className={`aib-cart${cartBump > 0 ? ' is-bumped' : ''}`}
            aria-label={`Xem giỏ hàng (${cartCount} sản phẩm)`}
            title={`Giỏ hàng (${cartCount})`}
          >
            <BudIcon name="cart" size={24} />
            <span className="aib-cart-badge" aria-hidden="true">
              {cartCount > 99 ? '99+' : cartCount}
            </span>
          </Link>
        </div>
      )}

      <button
        className="aib-launch"
        aria-label={open ? 'Đóng trợ lý AI' : 'Mở trợ lý AI'}
        aria-expanded={open}
        onClick={launch}
      >
        {open ? <BudIcon name="close" size={26} /> : <AiBrandMark size={30} />}
      </button>
    </div>
  );
}
