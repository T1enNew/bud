/**
 * Đăng nhập / Đăng ký — standalone botanical auth experience.
 *
 * Features a live auto-cycling Three.js 3D plant greenhouse showcase on the
 * brand panel (zero clicks needed), silky CSS-grid height & crossfade
 * transitions between Login and Register without layout jumps, and responsive
 * support across phones, iPads, and desktops.
 */

import { lazy, Suspense, useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { roleLandingPath, useAuth } from '@/contexts/AuthContext';
import { showToast } from '@/services/toast';
import { BudLogo } from '@/components/BudLogo';
import { BudIcon, type IconName } from '@/components/icons/BudIcon';
import type { ModelOptions } from '@/components/plant-model';
import './Auth.css';

const AuthPlantStage3D = lazy(() => import('@/components/AuthPlantStage3D'));

type Mode = 'login' | 'register';

const STAGE_DURATION_MS = 3800;

interface StageShowcase {
  id: string;
  stageLabel: string;
  speciesName: string;
  moisture: string;
  light: string;
  temp: string;
  caption: string;
  model: ModelOptions;
}

const SHOWCASE_STAGES: StageShowcase[] = [
  {
    id: 'seedling-bean',
    stageLabel: 'Cây con',
    speciesName: 'Đậu Leo Xanh',
    moisture: '70%',
    light: '74%',
    temp: '25°C',
    caption: 'Lá non vươn lên mỗi sáng theo nhịp tưới nước của bé',
    model: {
      stage: 'seedling',
      progress: 82,
      health: 96,
      form: 'vine',
      fruitShape: 'pod',
      fruitColor: '#7BC96F',
      flowerColor: '#F7E7B0',
      decoration: 'terracotta',
    },
  },
  {
    id: 'vegetative-tomato',
    stageLabel: 'Phát triển',
    speciesName: 'Cà Chua Đỏ',
    moisture: '64%',
    light: '82%',
    temp: '26°C',
    caption: 'Tán lá sum suê hơn nhờ cảm biến ẩm và dinh dưỡng cân bằng',
    model: {
      stage: 'vegetative',
      progress: 86,
      health: 98,
      form: 'bush',
      fruitShape: 'round',
      fruitColor: '#E8503A',
      flowerColor: '#FFD96B',
      decoration: 'ceramic',
    },
  },
  {
    id: 'flowering-sunflower',
    stageLabel: 'Ra hoa',
    speciesName: 'Hướng Dương',
    moisture: '58%',
    light: '90%',
    temp: '27°C',
    caption: 'Hoa vàng bung nở đón nắng, sẵn sàng thụ phấn đậu hạt',
    model: {
      stage: 'flowering',
      progress: 88,
      health: 98,
      form: 'head',
      fruitShape: 'head',
      fruitColor: '#8A6A3A',
      flowerColor: '#FFC83D',
      decoration: 'plain',
    },
  },
  {
    id: 'fruiting-pepper',
    stageLabel: 'Kết trái',
    speciesName: 'Ớt Lửa',
    moisture: '61%',
    light: '85%',
    temp: '26°C',
    caption: 'Trái chín đỏ rực trên cành — sắp đến ngày nhận chứng nhận thu hoạch',
    model: {
      stage: 'fruiting',
      progress: 92,
      health: 98,
      form: 'bush',
      fruitShape: 'cone',
      fruitColor: '#E03A2F',
      flowerColor: '#F4F0DC',
      decoration: 'porcelain',
    },
  },
];

const PITCH: Record<
  Mode,
  {
    badge: string;
    title: string;
    lines: { icon: IconName; text: string }[];
    foot: string;
  }
> = {
  login: {
    badge: 'Vườn 3D thời gian thực',
    title: 'Vườn của bé đang đợi',
    lines: [
      { icon: 'sprout', text: 'Theo dõi từng giai đoạn lớn lên của cây' },
      { icon: 'moisture', text: 'Chăm cây và đọc cảm biến ẩm, sáng, dinh dưỡng' },
      { icon: 'plant-chat', text: 'Hỏi Plant Buddy bất cứ lúc nào cây cần cứu' },
    ],
    foot: 'Cây vẫn lớn theo thời gian thật kể cả khi bạn không mở trang.',
  },
  register: {
    badge: 'Khởi đầu hành trình gieo hạt',
    title: 'Bắt đầu vườn đầu tiên',
    lines: [
      { icon: 'seed', text: 'Nuôi cây từ hạt tới ngày thu hoạch và nhận chứng nhận' },
      { icon: 'bulb', text: 'Mở khoá dần hệ thống cảm biến và thiết bị IoT ảo' },
      { icon: 'gift', text: 'Mua 3 sản phẩm trồng cây — tặng 1 suất workshop' },
    ],
    foot: 'Tạo tài khoản miễn phí trong vài giây, đồng bộ trên Web & App.',
  },
};

function passwordStrength(pw: string): { level: 0 | 1 | 2 | 3; label: string } {
  if (!pw) return { level: 0, label: '' };
  let score = 0;
  if (pw.length >= 6) score += 1;
  if (pw.length >= 10 || (/[A-Z]/.test(pw) && /[0-9]/.test(pw))) score += 1;
  if (/[^A-Za-z0-9]/.test(pw) && pw.length >= 8) score += 1;
  if (score <= 1) return { level: 1, label: 'Cơ bản' };
  if (score === 2) return { level: 2, label: 'Khá tốt' };
  return { level: 3, label: 'Mạnh' };
}

export default function Auth({ mode }: { mode: Mode }) {
  const { login, register, isLoggedIn, ready, user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [errorKey, setErrorKey] = useState(0);

  // Continuously auto-cycles through 3D plant stages — uninterrupted by tab switches.
  const [stageIdx, setStageIdx] = useState(2);

  const rawNext = searchParams.get('next') || '';
  const next = rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : '';

  useEffect(() => {
    setError('');
  }, [mode]);

  useEffect(() => {
    const id = window.setInterval(() => {
      setStageIdx((prev) => (prev + 1) % SHOWCASE_STAGES.length);
    }, STAGE_DURATION_MS);
    return () => window.clearInterval(id);
  }, []);

  if (ready && isLoggedIn && user) {
    return <Navigate to={roleLandingPath(user.role) || next || '/'} replace />;
  }

  function showFormError(msg: string) {
    setError(msg);
    setErrorKey((k) => k + 1);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');

    const cleanEmail = email.trim();
    if (mode === 'register' && name.trim().length < 2) {
      return showFormError('Nhập họ và tên của bạn.');
    }
    if (!cleanEmail || !password) return showFormError('Vui lòng điền đầy đủ thông tin.');
    if (!/\S+@\S+\.\S+/.test(cleanEmail)) return showFormError('Email không đúng định dạng.');
    if (mode === 'register' && password.length < 6) {
      return showFormError('Mật khẩu phải có ít nhất 6 ký tự.');
    }

    setBusy(true);
    try {
      const account =
        mode === 'login'
          ? await login(cleanEmail, password)
          : await register(name.trim(), cleanEmail, password);

      showToast(
        mode === 'login'
          ? 'Đăng nhập thành công!'
          : `Chào ${name.trim().split(' ').pop()}, vườn của bạn sẵn sàng rồi!`,
        'success',
      );

      navigate(roleLandingPath(account.role) || next || '/my-plants', { replace: true });
    } catch (err: any) {
      showFormError(err?.message || (mode === 'login' ? 'Đăng nhập thất bại.' : 'Đăng ký thất bại.'));
    } finally {
      setBusy(false);
    }
  }

  const isRegister = mode === 'register';
  const showcase = SHOWCASE_STAGES[stageIdx];
  const strength = passwordStrength(password);
  const showStrength = isRegister && password.length > 0;
  const otherHref = `${isRegister ? '/login' : '/register'}${location.search}`;

  return (
    <div className="auth-page" data-mode={mode}>
      {/* ── Brand 3D greenhouse showcase ───────────────────────────────────── */}
      <aside className="auth-aside" aria-label="Giới thiệu vườn Bud">
        <div className="auth-ambient" aria-hidden="true">
          <span className="auth-ring auth-ring-1" />
          <span className="auth-ring auth-ring-2" />
          <svg className="auth-float-leaf auth-float-leaf-1" viewBox="0 0 40 40">
            <path d="M32 8c0 14-8 22-18 22-4 0-7-1.2-8-2.6C7.6 14 17.5 8 32 8Z" fill="none" stroke="currentColor" strokeWidth="1.6" />
            <path d="M6 34c4.5-11 12-18 22-21" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
          </svg>
          <svg className="auth-float-leaf auth-float-leaf-2" viewBox="0 0 40 40">
            <path d="M32 8c0 14-8 22-18 22-4 0-7-1.2-8-2.6C7.6 14 17.5 8 32 8Z" fill="none" stroke="currentColor" strokeWidth="1.6" />
            <path d="M6 34c4.5-11 12-18 22-21" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
          </svg>
          <svg className="auth-float-leaf auth-float-leaf-3" viewBox="0 0 40 40">
            <path d="M32 8c0 14-8 22-18 22-4 0-7-1.2-8-2.6C7.6 14 17.5 8 32 8Z" fill="none" stroke="currentColor" strokeWidth="1.6" />
          </svg>
        </div>

        <Link to="/" className="auth-logo" aria-label="Bud — trang chủ">
          <BudLogo variant="dark" height={38} />
        </Link>

        <div className="auth-aside-inner">
          {/* Auto-cycling 3D botanical dome */}
          <div className="auth-stage-wrap">
            <div className="auth-greenhouse-outer">
              <div className="auth-greenhouse">
                <div className="auth-sun-orb" aria-hidden="true" />
                <div className="auth-stage-3d">
                  <Suspense fallback={<div className="auth-3d-skeleton" aria-hidden="true" />}>
                    <AuthPlantStage3D model={showcase.model} />
                  </Suspense>
                </div>
                <div className="auth-pedestal" aria-hidden="true" />
              </div>

              {/* Sensor badges tucked cleanly along the dome rim */}
              <div className="auth-sensor auth-sensor-moisture" key={`m-${showcase.id}`}>
                <BudIcon name="moisture" size={14} />
                <span>{showcase.moisture}</span>
              </div>
              <div className="auth-sensor auth-sensor-light" key={`l-${showcase.id}`}>
                <BudIcon name="light" size={14} />
                <span>{showcase.light}</span>
              </div>
              <div className="auth-sensor auth-sensor-temp" key={`t-${showcase.id}`}>
                <BudIcon name="thermo" size={14} />
                <span>{showcase.temp}</span>
              </div>
            </div>

            {/* Automatic live stage meta + smooth progress bar */}
            <div className="auth-stage-meta" key={`meta-${showcase.id}`}>
              <div className="auth-stage-title-row">
                <span className="auth-stage-dot" aria-hidden="true" />
                <strong>{showcase.stageLabel}</strong>
                <span className="auth-stage-sep" aria-hidden="true">·</span>
                <span>{showcase.speciesName}</span>
              </div>
              <p className="auth-stage-caption">{showcase.caption}</p>
            </div>

            <div className="auth-timeline" aria-hidden="true">
              {SHOWCASE_STAGES.map((st, idx) => (
                <div
                  key={st.id}
                  className={`auth-timeline-seg ${
                    idx < stageIdx ? 'done' : idx === stageIdx ? 'active' : ''
                  }`}
                >
                  <span
                    className="auth-timeline-fill"
                    key={idx === stageIdx ? `fill-${stageIdx}` : st.id}
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Smooth stacked crossfade between Login & Register brand copy */}
          <div className="auth-pitch-stack">
            {(['login', 'register'] as const).map((m) => {
              const p = PITCH[m];
              const active = mode === m;
              return (
                <div
                  key={m}
                  className={`auth-pitch auth-pitch-${m} ${active ? 'is-active' : ''}`}
                  aria-hidden={!active}
                >
                  <span className="auth-pitch-badge">
                    <BudIcon name="leaf" size={14} />
                    {p.badge}
                  </span>
                  <h2>{p.title}</h2>
                  <ul>
                    {p.lines.map((line) => (
                      <li key={line.text}>
                        <span className="auth-pitch-ic">
                          <BudIcon name={line.icon} size={16} />
                        </span>
                        <span>{line.text}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="auth-aside-foot">{p.foot}</p>
                </div>
              );
            })}
          </div>
        </div>
      </aside>

      {/* ── Form side ──────────────────────────────────────────────────────── */}
      <main className="auth-main">
        <svg className="auth-corner-sprig" viewBox="0 0 220 220" aria-hidden="true">
          <path
            d="M210 212C176 164 134 128 74 96M152 150c6-28 24-44 46-46-2 24-18 42-46 46ZM122 126c-28 4-48-8-56-28 24-4 46 6 56 28ZM94 108c4-22 18-36 36-38-2 20-14 34-36 38Z"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>

        <div className="auth-card">
          {/* Compact mobile brand strip (visible <= 900px) */}
          <div className="auth-mobile-banner">
            <Link to="/" className="auth-mobile-logo" aria-label="Bud — trang chủ">
              <BudLogo variant="light" height={34} />
            </Link>
            <div className="auth-mobile-emblem" aria-hidden="true">
              <BudIcon name={isRegister ? 'seed' : 'sprout'} size={22} />
            </div>
          </div>

          <Link to="/" className="auth-back">
            <BudIcon name="arrow-right" size={16} />
            <span>Về trang chủ</span>
          </Link>

          {/* Smooth directional crossfade for title & subtitle (zero layout jump) */}
          <div className="auth-head-stack">
            <div className={`auth-head auth-head-login ${!isRegister ? 'is-active' : ''}`} aria-hidden={isRegister}>
              <h1>Chào mừng trở lại</h1>
              <p>Đăng nhập để chăm khu vườn và xem đơn hàng của bạn.</p>
            </div>
            <div className={`auth-head auth-head-register ${isRegister ? 'is-active' : ''}`} aria-hidden={!isRegister}>
              <h1>Tạo tài khoản Bud</h1>
              <p>Bắt đầu khu vườn kỷ niệm cùng bé chỉ trong một phút.</p>
            </div>
          </div>

          {/* Segmented tab switcher with silky sliding pill */}
          <div className="auth-tabs" role="tablist" data-mode={mode}>
            <span className="auth-tabs-slider" aria-hidden="true" />
            <Link
              to={`/login${location.search}`}
              role="tab"
              aria-selected={!isRegister}
              className={!isRegister ? 'active' : ''}
            >
              Đăng nhập
            </Link>
            <Link
              to={`/register${location.search}`}
              role="tab"
              aria-selected={isRegister}
              className={isRegister ? 'active' : ''}
            >
              Đăng ký
            </Link>
          </div>

          <form onSubmit={submit} noValidate className="auth-form">
            {/* Smooth CSS-grid accordion for "Họ và tên" — zero vertical snap */}
            <div
              className={`auth-collapse ${isRegister ? 'is-open' : ''}`}
              aria-hidden={!isRegister}
            >
              <div className="auth-collapse-inner">
                <div className="auth-field">
                  <label htmlFor="auth-name">
                    Họ và tên <i>*</i>
                  </label>
                  <div className="auth-input-wrap">
                    <span className="auth-input-ic" aria-hidden="true">
                      <BudIcon name="user" size={18} />
                    </span>
                    <input
                      id="auth-name"
                      name="name"
                      type="text"
                      className="auth-input"
                      autoComplete="name"
                      placeholder="Nguyễn Văn A"
                      value={name}
                      tabIndex={isRegister ? 0 : -1}
                      onChange={(e) => setName(e.target.value)}
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="auth-field">
              <label htmlFor="auth-email">
                Email <i>*</i>
              </label>
              <div className="auth-input-wrap">
                <span className="auth-input-ic" aria-hidden="true">
                  <BudIcon name="mail" size={18} />
                </span>
                <input
                  id="auth-email"
                  name="email"
                  className="auth-input"
                  type="email"
                  autoComplete="email"
                  placeholder="email@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
            </div>

            <div className="auth-field">
              <label htmlFor="auth-password">
                Mật khẩu <i>*</i>
              </label>
              <div className="auth-input-wrap auth-pass">
                <span className="auth-input-ic" aria-hidden="true">
                  <BudIcon name="lock" size={18} />
                </span>
                <input
                  id="auth-password"
                  name="password"
                  className="auth-input"
                  type={showPass ? 'text' : 'password'}
                  autoComplete={isRegister ? 'new-password' : 'current-password'}
                  placeholder={isRegister ? 'Ít nhất 6 ký tự' : 'Nhập mật khẩu'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  className="auth-pass-toggle"
                  aria-label={showPass ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  onClick={() => setShowPass((v) => !v)}
                >
                  {showPass ? 'Ẩn' : 'Hiện'}
                </button>
              </div>

              {/* Smooth accordion for password strength meter */}
              <div className={`auth-strength-collapse ${showStrength ? 'is-open' : ''}`} aria-hidden={!showStrength}>
                <div className="auth-strength-collapse-inner">
                  <div className={`auth-strength level-${strength.level}`} aria-live="polite">
                    <div className="auth-strength-bars" aria-hidden="true">
                      <span />
                      <span />
                      <span />
                    </div>
                    <span className="auth-strength-label">Độ mạnh: {strength.label}</span>
                  </div>
                </div>
              </div>
            </div>

            {error && (
              <p className="auth-error" role="alert" key={errorKey}>
                <BudIcon name="warning" size={17} />
                <span>{error}</span>
              </p>
            )}

            <button className="auth-submit" type="submit" disabled={busy}>
              {busy ? (
                <>
                  <span className="auth-spinner" aria-hidden="true" />
                  <span>{isRegister ? 'Đang tạo tài khoản…' : 'Đang đăng nhập…'}</span>
                </>
              ) : (
                <>
                  <span className="auth-submit-label-stack">
                    <span className={`auth-submit-label ${!isRegister ? 'is-active' : ''}`}>
                      Đăng nhập
                    </span>
                    <span className={`auth-submit-label ${isRegister ? 'is-active' : ''}`}>
                      Tạo tài khoản
                    </span>
                  </span>
                  <span className="auth-submit-arrow" aria-hidden="true">
                    <BudIcon name="arrow-right" size={18} />
                  </span>
                </>
              )}
            </button>
          </form>

          <p className="auth-switch">
            {isRegister ? 'Đã có tài khoản?' : 'Chưa có tài khoản?'}{' '}
            <Link to={otherHref}>
              {isRegister ? 'Đăng nhập ngay' : 'Tạo tài khoản miễn phí'}
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
