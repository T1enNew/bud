import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { BudIcon, type IconName } from '@/components/icons/BudIcon';
import './About.css';

/** Factual highlights of the Bud experience. */
const HIGHLIGHTS = [
  { value: '6', label: 'giống cây để bé tự chọn' },
  { value: '8', label: 'chặng lớn lên từ hạt đến thu hoạch' },
  { value: '4–12', label: 'độ tuổi phù hợp cùng ba mẹ' },
  { value: '24/7', label: 'Plant Buddy AI đồng hành' },
];

/** Everyday family needs and how Bud answers each. */
const PROBLEMS: Array<{ icon: IconName; problem: string; detail: string; answer: string }> = [
  {
    icon: 'bolt',
    problem: 'Giảm thời gian màn hình thụ động',
    detail: 'Bé dễ bị cuốn vào video ngắn khi ở nhà thiếu một hoạt động tay chân đủ cuốn hút.',
    answer: 'Một chậu cây thật kết hợp khu vườn 3D tạo thói quen lành mạnh để bé ghé thăm và chăm sóc mỗi ngày.',
  },
  {
    icon: 'info',
    problem: 'Dễ bắt đầu, không lo bỏ dở',
    detail: 'Nhiều gia đình muốn trồng cây cùng con nhưng lúng túng không biết chọn hạt, pha đất hay chăm từng ngày ra sao.',
    answer: 'Bộ kit có sẵn đầy đủ hạt giống, chậu, đất nén, thẻ cột mốc cùng Plant Buddy AI hướng dẫn rõ ràng từng bước.',
  },
  {
    icon: 'trophy',
    problem: 'Lưu giữ trọn vẹn khoảnh khắc lớn khôn',
    detail: 'Niềm vui ngày bé vẽ chậu, đón mầm xanh đầu tiên hay thu hoạch trái chín rất dễ trôi qua nếu không ghi lại.',
    answer: 'Cây Kỷ Niệm lưu từng bức ảnh, video và lời nhắn của gia đình gắn liền với 8 chặng phát triển của cây.',
  },
];

/** The four pieces of Bud, in the order a family meets them. */
const PILLARS: Array<{ icon: IconName; title: string; text: string; to: string; cta: string }> = [
  {
    icon: 'seed',
    title: 'Bộ kit & cây 3D',
    text: 'Hộp kit trồng cây thật kèm mã kích hoạt khu vườn 3D qua 8 chặng với cảm biến và thiết bị IoT trực quan.',
    to: '/shop',
    cta: 'Xem bộ kit',
  },
  {
    icon: 'chat',
    title: 'Plant Buddy AI',
    text: 'Trợ lý thân thiện giải đáp mọi câu hỏi tò mò của bé và gợi ý cách chăm cây mỗi ngày.',
    to: '/ai',
    cta: 'Trò chuyện ngay',
  },
  {
    icon: 'album',
    title: 'Cây Kỷ Niệm',
    text: 'Album số lưu giữ ảnh, video và những câu chuyện nhỏ của gia đình thành từng chiếc lá.',
    to: '/my-plants',
    cta: 'Mở khu vườn',
  },
  {
    icon: 'pot',
    title: 'Workshop gia đình',
    text: 'Không gian cuối tuần để bé vẽ chậu, tự tay gieo hạt thật và mang người bạn xanh về nhà.',
    to: '/workshop',
    cta: 'Xem lịch mở lớp',
  },
];

/** Real build journey from September to December 2026. */
const MILESTONES = [
  {
    when: 'Tháng 9 / 2026',
    title: 'Khởi động & thiết kế',
    text: 'Phác thảo trải nghiệm kết hợp bộ kit trồng cây thật với khu vườn 3D, đặt nền móng kiến trúc và giao diện Bud.',
  },
  {
    when: 'Tháng 10 / 2026',
    title: 'Xây dựng khu vườn 3D',
    text: 'Hoàn thiện mô phỏng 6 giống cây qua 8 chặng phát triển, cảm biến chăm cây và quy trình kích hoạt mã bộ kit.',
  },
  {
    when: 'Tháng 11 / 2026',
    title: 'Cây Kỷ Niệm, AI & Workshop',
    text: 'Tích hợp album Cây Kỷ Niệm, trợ lý Plant Buddy AI, đăng ký workshop gia đình và cổng quản trị vận hành.',
  },
  {
    when: 'Tháng 12 / 2026',
    title: 'Hoàn thiện & ra mắt Bud',
    text: 'Tối ưu trải nghiệm trên mọi thiết bị và đưa toàn bộ hệ sinh thái Bud vào hoạt động chính thức.',
  },
];

const BELIEFS: Array<{ icon: IconName; title: string; text: string }> = [
  {
    icon: 'sprout',
    title: 'Thiên nhiên là lớp học đầu tiên',
    text: 'Gieo hạt, tưới nước và kiên nhẫn chờ cây lớn giúp bé học cách quan sát và có trách nhiệm.',
  },
  {
    icon: 'heart',
    title: 'Gia đình trong từng chiếc lá',
    text: 'Mỗi bộ kit là một khoảng thời gian chất lượng: cùng đặt tên cây, cùng chăm sóc và kể chuyện mỗi tối.',
  },
  {
    icon: 'leaf',
    title: 'Công nghệ vừa đủ, kỷ niệm dài lâu',
    text: 'Công nghệ giúp hướng dẫn và lưu giữ ký ức — còn trải nghiệm chạm vào đất, nước và nắng diễn ra ngoài đời thật.',
  },
];

export default function About() {
  useEffect(() => {
    document.title = 'Giới thiệu — Bud';
  }, []);

  return (
    <>
      {/* ── Hero ─────────────────────────────────────────────────────── */}
      <div className="ab-hero">
        <div className="container ab-hero-grid">
          <div className="ab-hero-copy">
            <div className="breadcrumb ab-crumb">
              <Link to="/">Trang chủ</Link> › Giới thiệu
            </div>
            <span className="ab-kicker">
              <BudIcon name="sprout" size={15} /> Về Bud
            </span>
            <h1>
              Gieo hạt mỗi ngày,
              <span>lớn lên cùng bé</span>
            </h1>
            <p>
              Bud kết hợp niềm vui trồng cây thật với trải nghiệm khu vườn 3D và nhật ký kỷ niệm số — để mỗi ngày
              chăm cây trở thành khoảng thời gian chậm lại ấm áp của cả gia đình.
            </p>
            <div className="ab-hero-actions">
              <Link to="/shop" className="btn btn-primary btn-lg">
                Khám phá bộ kit
                <BudIcon name="arrow-right" size={18} />
              </Link>
              <a href="#hanh-trinh" className="btn btn-outline btn-lg">
                Cách Bud hoạt động
              </a>
            </div>
          </div>
          <div className="ab-hero-art">
            <img src="/assets/images/banner/about-banner.png" alt="Bé và gia đình cùng chăm cây Bud" />
            <span className="ab-hero-note">
              <BudIcon name="heart" size={16} /> Trồng cây thật · Lưu kỷ niệm số
            </span>
          </div>
        </div>
      </div>

      {/* ── Highlights ───────────────────────────────────────────────── */}
      <div className="container">
        <ul className="ab-stats">
          {HIGHLIGHTS.map((s) => (
            <li key={s.label}>
              <strong>{s.value}</strong>
              <span>{s.label}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* ── Why Bud ──────────────────────────────────────────────────── */}
      <section className="ab-section" id="vi-sao">
        <div className="container">
          <div className="ab-head">
            <span className="label">Vì sao chọn Bud</span>
            <h2>Một hoạt động xanh, trọn vẹn cho cả nhà</h2>
          </div>
          <div className="ab-problems">
            {PROBLEMS.map((p) => (
              <article className="ab-problem" key={p.problem}>
                <span className="ab-icon">
                  <BudIcon name={p.icon} size={22} />
                </span>
                <h3>{p.problem}</h3>
                <p className="ab-problem-detail">{p.detail}</p>
                <p className="ab-problem-answer">
                  <BudIcon name="check" size={15} />
                  <span>{p.answer}</span>
                </p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* ── What Bud includes ────────────────────────────────────────── */}
      <section className="ab-section ab-tinted">
        <div className="container">
          <div className="ab-head">
            <span className="label">Hệ sinh thái Bud</span>
            <h2>Bốn mảnh ghép, một trải nghiệm liền mạch</h2>
          </div>
          <div className="ab-pillars">
            {PILLARS.map((p, i) => (
              <Link to={p.to} className="ab-pillar" key={p.title}>
                <span className="ab-pillar-n">0{i + 1}</span>
                <span className="ab-icon">
                  <BudIcon name={p.icon} size={22} />
                </span>
                <strong>{p.title}</strong>
                <span className="ab-pillar-text">{p.text}</span>
                <span className="ab-pillar-cta">
                  {p.cta} <BudIcon name="arrow-right" size={14} />
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* ── Journey + Values ─────────────────────────────────────────── */}
      <section className="ab-section" id="hanh-trinh">
        <div className="container">
          <div className="ab-head">
            <span className="label">Hành trình</span>
            <h2>Từ ý tưởng đến sản phẩm hoàn chỉnh</h2>
          </div>
          <ol className="ab-journey">
            {MILESTONES.map((m, i) => (
              <li key={m.when} className={i === MILESTONES.length - 1 ? 'is-now' : ''}>
                <span className="ab-dot" />
                <span className="ab-when">{m.when}</span>
                <strong>{m.title}</strong>
                <p>{m.text}</p>
              </li>
            ))}
          </ol>

          <div className="ab-beliefs">
            {BELIEFS.map((b) => (
              <div className="ab-belief" key={b.title}>
                <span className="ab-icon is-soft">
                  <BudIcon name={b.icon} size={20} />
                </span>
                <div>
                  <strong>{b.title}</strong>
                  <p>{b.text}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Contact ──────────────────────────────────────────────────── */}
      <section className="ab-section ab-tinted" id="lien-he-ve">
        <div className="container">
          <div className="ab-contact">
            <div>
              <strong>Bạn muốn hợp tác hoặc góp ý cùng Bud?</strong>
              <p>
                Phụ huynh cần tư vấn bộ kit phù hợp, giáo viên muốn mang hoạt động gieo hạt vào lớp học, hay đối tác
                muốn phối hợp tổ chức workshop — hãy nhắn cho Bud nhé.
              </p>
            </div>
            <Link to="/contact" className="btn btn-white btn-lg">
              Gửi lời nhắn
              <BudIcon name="arrow-right" size={18} />
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
