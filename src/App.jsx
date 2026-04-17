/**
 * AFE 2026 Attack Mode — Supabase Edition
 * Real-time multi-user. All goals shared across devices instantly.
 */
import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { supabase } from './supabase';

/* ─── TOKENS ─────────────────────────────────────── */
const RED = '#D0021B';
const RED_H = '#A80016';
const CANVAS = '#F7F7F8';
const WHITE = '#FFFFFF';
const BORDER = '#E8E8EC';
const T900 = '#111114';
const T600 = '#6B6B7A';
const T400 = '#A0A0AE';

/* ─── GLOBAL CSS ─────────────────────────────────── */
const G = `
 @import url('https://fonts.googleapis.com/css2?family=Syne:wght@700;800&family=Epilogue:wght@300;400;500;600&display=swap');
 *,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
 html{-webkit-font-smoothing:antialiased}
 body{font-family:'Epilogue',sans-serif;background:${CANVAS};color:${T900};min-height:100vh}
 input,select,textarea,button{font-family:'Epilogue',sans-serif}
 ::-webkit-scrollbar{width:3px;height:3px}
 ::-webkit-scrollbar-thumb{background:${BORDER};border-radius:99px}
 ::selection{background:${RED}22}
 @keyframes up{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:translateY(0)}}
 @keyframes spin{to{transform:rotate(360deg)}}
 @keyframes toastSlide{from{opacity:0;transform:translateX(24px)}to{opacity:1;transform:translateX(0)}}
 @keyframes pulse{0%,100%{opacity:1}50%{opacity:.4}}
 @keyframes shimmer{0%{background-position:-400px 0}100%{background-position:400px 0}}
 `;

/* ─── CATEGORIES ─────────────────────────────────── */
const CATS = [
  'AI & Automation',
  'Forecasting & Planning',
  'Reporting & Data',
  'Leadership & Mentoring',
  'Networking',
  'Communication & Storytelling',
  'Operations & Supply Chain',
  'Technical Skills',
  'Personal Growth & Feedback',
  'Collaboration',
  'Business & Sales',
  'Processes, Guidelines & Documentation',
];

const CAT_COLOR = {
  'AI & Automation': '#6D28D9',
  'Forecasting & Planning': '#1D4ED8',
  'Reporting & Data': '#0369A1',
  'Leadership & Mentoring': '#B45309',
  Networking: '#0F766E',
  'Communication & Storytelling': '#BE185D',
  'Operations & Supply Chain': '#4338CA',
  'Technical Skills': '#0891B2',
  'Personal Growth & Feedback': '#16A34A',
  Collaboration: '#D0021B',
  'Business & Sales': '#0D9488',
  'Processes, Guidelines & Documentation': '#64748B',
};

const STATUSES = ['Open', 'In Progress', 'Completed'];
const STATUS_CFG = {
  Open: { color: '#2563EB', bg: '#EFF6FF' },
  'In Progress': { color: '#D97706', bg: '#FFFBEB' },
  Completed: { color: '#059669', bg: '#ECFDF5' },
};

/* ─── UTILS ──────────────────────────────────────── */
const ini = (n) =>
  n
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('');
const ago = (ts) => {
  const d = Date.now() - new Date(ts).getTime();
  if (d < 60000) return 'just now';
  if (d < 3600000) return `${Math.floor(d / 60000)}m ago`;
  if (d < 86400000) return `${Math.floor(d / 3600000)}h ago`;
  return `${Math.floor(d / 86400000)}d ago`;
};
const PALETTE = [
  '#D0021B',
  '#1D4ED8',
  '#6D28D9',
  '#059669',
  '#D97706',
  '#0891B2',
  '#BE185D',
  '#0F766E',
];
const avatarBg = (n) =>
  PALETTE[
    n.split('').reduce((a, c) => a + c.charCodeAt(0), 0) % PALETTE.length
  ];

const calcBoard = (goals) => {
  const m = {};
  const add = (n, p) => {
    m[n] = (m[n] || 0) + p;
  };
  goals.forEach((g) => {
    add(g.created_by, 10);
    if (g.status === 'Completed') add(g.created_by, 20);
    (g.supporters || []).forEach((s) => add(s, 5));
  });
  return Object.entries(m)
    .map(([name, pts]) => ({ name, pts }))
    .sort((a, b) => b.pts - a.pts);
};

/* ─── USER STORAGE (name only, stays local) ──────── */
const getUser = () => {
  try {
    return localStorage.getItem('afe26_user') || null;
  } catch {
    return null;
  }
};
const saveUser = (n) => {
  try {
    localStorage.setItem('afe26_user', n);
  } catch {}
};
const removeUser = () => {
  try {
    localStorage.removeItem('afe26_user');
  } catch {}
};

/* ─── SUPABASE DATA LAYER ────────────────────────── */

// Fetch all goals with their supporters
async function fetchGoals() {
  const { data: goals, error } = await supabase
    .from('goals')
    .select('*, supporters(user_name)')
    .order('created_at', { ascending: false });

  if (error) {
    console.error('fetchGoals:', error);
    return [];
  }

  return goals.map((g) => ({
    ...g,
    supporters: (g.supporters || []).map((s) => s.user_name),
  }));
}

async function insertGoal({ title, description, category, createdBy }) {
  const { data, error } = await supabase
    .from('goals')
    .insert({
      title,
      description,
      category,
      status: 'Open',
      created_by: createdBy,
    })
    .select()
    .single();
  if (error) {
    console.error('insertGoal:', error);
    return null;
  }
  return { ...data, supporters: [] };
}

async function updateGoalFields(id, fields) {
  const { error } = await supabase.from('goals').update(fields).eq('id', id);
  if (error) console.error('updateGoal:', error);
}

async function addSupporter(goalId, userName) {
  const { error } = await supabase
    .from('supporters')
    .insert({ goal_id: goalId, user_name: userName });
  if (error && error.code !== '23505') console.error('addSupporter:', error); // ignore duplicate
}

async function removeSupporter(goalId, userName) {
  const { error } = await supabase
    .from('supporters')
    .delete()
    .eq('goal_id', goalId)
    .eq('user_name', userName);
  if (error) console.error('removeSupporter:', error);
}

/* ─── PRIMITIVES ─────────────────────────────────── */

function Avatar({ name, size = 32, style: sx = {} }) {
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: '50%',
        background: avatarBg(name),
        color: '#fff',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: size * 0.36,
        fontWeight: 700,
        flexShrink: 0,
        letterSpacing: '-.02em',
        ...sx,
      }}
    >
      {ini(name)}
    </div>
  );
}

function CatPill({ cat }) {
  const c = CAT_COLOR[cat] || T600;
  return (
    <span
      style={{
        display: 'inline-block',
        padding: '3px 9px',
        borderRadius: 99,
        fontSize: 11,
        fontWeight: 600,
        background: c + '16',
        color: c,
        letterSpacing: '.01em',
        whiteSpace: 'nowrap',
      }}
    >
      {cat}
    </span>
  );
}

function StatusPill({ status }) {
  const s = STATUS_CFG[status] || STATUS_CFG['Open'];
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 5,
        padding: '3px 10px',
        borderRadius: 99,
        fontSize: 11,
        fontWeight: 600,
        background: s.bg,
        color: s.color,
      }}
    >
      <span
        style={{
          width: 5,
          height: 5,
          borderRadius: '50%',
          background: s.color,
        }}
      />
      {status}
    </span>
  );
}

function Spinner({ dark = false }) {
  const c = dark ? `rgba(0,0,0,.25)` : `rgba(255,255,255,.3)`;
  const tc = dark ? T900 : '#fff';
  return (
    <span
      style={{
        width: 16,
        height: 16,
        border: `2px solid ${c}`,
        borderTopColor: tc,
        borderRadius: '50%',
        display: 'inline-block',
        animation: 'spin .7s linear infinite',
      }}
    />
  );
}

// Skeleton card for loading state
function SkeletonCard() {
  const bar = (w, h = 12, mb = 0) => (
    <div
      style={{
        width: w,
        height: h,
        borderRadius: 6,
        marginBottom: mb,
        background:
          'linear-gradient(90deg,#f0f0f3 25%,#e8e8ec 50%,#f0f0f3 75%)',
        backgroundSize: '400px 100%',
        animation: 'shimmer 1.4s ease infinite',
      }}
    />
  );
  return (
    <div
      style={{
        background: WHITE,
        border: `1px solid ${BORDER}`,
        borderRadius: 12,
        padding: '20px',
        display: 'flex',
        flexDirection: 'column',
        gap: 14,
      }}
    >
      {bar('40%', 10)}
      {bar('85%', 16, 4)}
      {bar('70%', 12)}
      {bar('55%', 12)}
      <div style={{ height: 1, background: CANVAS }} />
      {bar('100%', 36)}
    </div>
  );
}

/* ─── TOASTS ─────────────────────────────────────── */
function Toasts({ list, remove }) {
  return (
    <div
      style={{
        position: 'fixed',
        top: 16,
        right: 16,
        zIndex: 9999,
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
        maxWidth: 320,
        pointerEvents: 'none',
      }}
    >
      {list.map((t) => (
        <div
          key={t.id}
          style={{
            background: t.celebrate ? '#111114' : WHITE,
            border: `1px solid ${t.celebrate ? '#2a2a2a' : BORDER}`,
            borderRadius: 12,
            padding: '13px 15px',
            boxShadow: '0 8px 32px rgba(0,0,0,.14)',
            animation: 'toastSlide .3s ease',
            pointerEvents: 'all',
            display: 'flex',
            gap: 10,
            alignItems: 'flex-start',
          }}
        >
          <span style={{ fontSize: 17, flexShrink: 0, marginTop: 1 }}>
            {t.celebrate ? '🎉' : '✓'}
          </span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <p
              style={{
                fontSize: 13,
                fontWeight: 600,
                color: t.celebrate ? '#fff' : T900,
                marginBottom: 2,
                lineHeight: 1.4,
              }}
            >
              {t.title}
            </p>
            <p
              style={{
                fontSize: 12,
                color: t.celebrate ? 'rgba(255,255,255,.45)' : T600,
                lineHeight: 1.4,
              }}
            >
              {t.msg}
            </p>
          </div>
          <button
            onClick={() => remove(t.id)}
            style={{
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              color: T400,
              fontSize: 16,
              lineHeight: 1,
              flexShrink: 0,
            }}
          >
            ×
          </button>
        </div>
      ))}
    </div>
  );
}

/* ─── LOGIN ──────────────────────────────────────── */
function Login({ onLogin }) {
  const [name, setName] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    setTimeout(() => ref.current?.focus(), 400);
  }, []);

  const go = async () => {
    const v = name.trim();
    if (v.length < 2) {
      setErr('Enter your full name.');
      return;
    }
    setErr('');
    setBusy(true);
    await new Promise((r) => setTimeout(r, 300));
    saveUser(v);
    onLogin(v);
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        background: WHITE,
        padding: 24,
        position: 'relative',
      }}
    >
      <div
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          height: 3,
          background: RED,
        }}
      />
      <div style={{ width: '100%', maxWidth: 400, animation: 'up .5s ease' }}>
        <div style={{ marginBottom: 48 }}>
          <p
            style={{
              fontSize: 11,
              fontWeight: 600,
              color: T400,
              letterSpacing: '.1em',
              textTransform: 'uppercase',
              marginBottom: 10,
            }}
          >
            AFE 2026
          </p>
          <h1
            style={{
              fontFamily: 'Syne,sans-serif',
              fontSize: 52,
              fontWeight: 800,
              color: T900,
              letterSpacing: '-2.5px',
              lineHeight: 0.95,
              marginBottom: 14,
            }}
          >
            Attack<span style={{ color: RED }}>Mode</span>
          </h1>
          <p
            style={{
              fontSize: 15,
              color: T600,
              fontWeight: 300,
              lineHeight: 1.65,
            }}
          >
            Log your goal. Find a collaborator.
            <br />
            Make it happen.
          </p>
        </div>
        <div style={{ marginBottom: 12 }}>
          <label
            style={{
              display: 'block',
              fontSize: 11,
              fontWeight: 600,
              color: T400,
              letterSpacing: '.08em',
              textTransform: 'uppercase',
              marginBottom: 8,
            }}
          >
            Your name
          </label>
          <input
            ref={ref}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setErr('');
            }}
            onKeyDown={(e) => e.key === 'Enter' && go()}
            placeholder="e.g. Maria Schmidt"
            style={{
              width: '100%',
              padding: '13px 14px',
              border: `1.5px solid ${err ? RED : BORDER}`,
              borderRadius: 8,
              fontSize: 15,
              color: T900,
              outline: 'none',
              background: WHITE,
              transition: 'border .15s',
            }}
            onFocus={(e) => (e.target.style.borderColor = err ? RED : '#999')}
            onBlur={(e) => (e.target.style.borderColor = err ? RED : BORDER)}
          />
          {err && (
            <p style={{ fontSize: 12, color: RED, marginTop: 6 }}>{err}</p>
          )}
        </div>
        <button
          onClick={go}
          disabled={busy}
          style={{
            width: '100%',
            padding: '13px',
            background: RED,
            color: '#fff',
            border: 'none',
            borderRadius: 8,
            fontSize: 15,
            fontWeight: 600,
            cursor: busy ? 'not-allowed' : 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            opacity: busy ? 0.7 : 1,
            transition: 'background .15s',
          }}
          onMouseEnter={(e) => {
            if (!busy) e.currentTarget.style.background = RED_H;
          }}
          onMouseLeave={(e) => (e.currentTarget.style.background = RED)}
        >
          {busy ? <Spinner /> : 'Enter →'}
        </button>
        <p
          style={{
            fontSize: 12,
            color: T400,
            marginTop: 20,
            textAlign: 'center',
          }}
        >
          No account needed — just your name.
        </p>
      </div>
    </div>
  );
}

/* ─── GOAL CARD ──────────────────────────────────── */
function GoalCard({ goal, me, onSupport, onEdit, onStatusChange, saving }) {
  const isMine = goal.created_by === me;
  const helping = (goal.supporters || []).includes(me);

  return (
    <div
      style={{
        background: WHITE,
        border: `1px solid ${BORDER}`,
        borderRadius: 12,
        padding: '20px 20px 16px',
        display: 'flex',
        flexDirection: 'column',
        gap: 14,
        transition: 'box-shadow .18s,border-color .18s',
        opacity: saving ? 0.6 : 1,
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.boxShadow = '0 4px 20px rgba(0,0,0,.07)';
        e.currentTarget.style.borderColor = '#d4d4da';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.boxShadow = 'none';
        e.currentTarget.style.borderColor = BORDER;
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          gap: 8,
        }}
      >
        <CatPill cat={goal.category} />
        <StatusPill status={goal.status} />
      </div>

      <div>
        <h3
          style={{
            fontFamily: 'Syne,sans-serif',
            fontSize: 17,
            fontWeight: 700,
            color: T900,
            lineHeight: 1.3,
            marginBottom: 7,
          }}
        >
          {goal.title}
        </h3>
        <p
          style={{
            fontSize: 13,
            color: T600,
            lineHeight: 1.65,
            display: '-webkit-box',
            WebkitLineClamp: 3,
            WebkitBoxOrient: 'vertical',
            overflow: 'hidden',
          }}
        >
          {goal.description}
        </p>
      </div>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Avatar name={goal.created_by} size={26} />
          <span style={{ fontSize: 13, color: T600 }}>
            {goal.created_by.split(' ')[0]}
          </span>
          <span style={{ fontSize: 12, color: T400 }}>
            · {ago(goal.created_at)}
          </span>
        </div>
        {(goal.supporters || []).length > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            <div style={{ display: 'flex' }}>
              {goal.supporters.slice(0, 3).map((s, i) => (
                <Avatar
                  key={s}
                  name={s}
                  size={22}
                  style={{
                    marginLeft: i > 0 ? -6 : 0,
                    border: `2px solid ${WHITE}`,
                  }}
                />
              ))}
            </div>
            {goal.supporters.length > 3 && (
              <span style={{ fontSize: 12, color: T400 }}>
                +{goal.supporters.length - 3}
              </span>
            )}
          </div>
        )}
      </div>

      <div
        style={{
          display: 'flex',
          gap: 8,
          paddingTop: 6,
          borderTop: `1px solid ${CANVAS}`,
        }}
      >
        {isMine ? (
          <>
            <select
              value={goal.status}
              onChange={(e) => onStatusChange(goal.id, e.target.value)}
              style={{
                flex: 1,
                padding: '8px 10px',
                border: `1px solid ${BORDER}`,
                borderRadius: 7,
                fontSize: 13,
                fontWeight: 500,
                color: T600,
                background: CANVAS,
                cursor: 'pointer',
                outline: 'none',
                appearance: 'none',
                backgroundImage:
                  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='6' viewBox='0 0 10 6'%3E%3Cpath fill='%23A0A0AE' d='M0 0l5 6 5-6z'/%3E%3C/svg%3E\")",
                backgroundRepeat: 'no-repeat',
                backgroundPosition: 'right 10px center',
                paddingRight: 28,
              }}
            >
              {STATUSES.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <button
              onClick={() => onEdit(goal)}
              style={{
                padding: '8px 16px',
                border: `1px solid ${BORDER}`,
                borderRadius: 7,
                background: WHITE,
                fontSize: 13,
                fontWeight: 500,
                color: T600,
                cursor: 'pointer',
                transition: 'all .15s',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.borderColor = '#999';
                e.currentTarget.style.color = T900;
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.borderColor = BORDER;
                e.currentTarget.style.color = T600;
              }}
            >
              Edit
            </button>
          </>
        ) : (
          <button
            onClick={() => onSupport(goal.id, helping)}
            style={{
              flex: 1,
              padding: '9px 12px',
              borderRadius: 7,
              fontSize: 13,
              fontWeight: 600,
              cursor: 'pointer',
              transition: 'all .15s',
              border: `1px solid ${helping ? BORDER : RED}`,
              background: helping ? CANVAS : WHITE,
              color: helping ? T400 : RED,
            }}
            onMouseEnter={(e) => {
              if (!helping) {
                e.currentTarget.style.background = RED;
                e.currentTarget.style.color = '#fff';
              }
            }}
            onMouseLeave={(e) => {
              if (!helping) {
                e.currentTarget.style.background = WHITE;
                e.currentTarget.style.color = RED;
              }
            }}
          >
            {helping ? '✓ Supporting' : 'I can help →'}
          </button>
        )}
      </div>
    </div>
  );
}

/* ─── GOAL FORM ──────────────────────────────────── */
function GoalForm({ me, initial, onSave, onCancel }) {
  const editing = !!initial;
  const [form, setForm] = useState({
    title: initial?.title || '',
    description: initial?.description || '',
    category: initial?.category || '',
  });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const validate = () => {
    const e = {};
    if (!form.title.trim()) e.title = 'Add a title.';
    if (!form.description.trim()) e.description = 'Describe your goal.';
    if (!form.category) e.category = 'Pick a category.';
    setErrors(e);
    return !Object.keys(e).length;
  };

  const submit = async () => {
    if (!validate()) return;
    setBusy(true);
    try {
      await onSave({ ...form });
    } finally {
      setBusy(false);
    }
  };

  const fStyle = (err) => ({
    width: '100%',
    padding: '12px 13px',
    border: `1.5px solid ${err ? RED : BORDER}`,
    borderRadius: 8,
    fontSize: 14,
    color: T900,
    outline: 'none',
    transition: 'border .15s',
    background: WHITE,
  });

  return (
    <div style={{ paddingBottom: 80, minHeight: '100vh', background: WHITE }}>
      <div
        style={{
          background: WHITE,
          borderBottom: `1px solid ${BORDER}`,
          padding: '16px 20px',
          position: 'sticky',
          top: 0,
          zIndex: 50,
          display: 'flex',
          alignItems: 'center',
          gap: 12,
        }}
      >
        <button
          onClick={onCancel}
          style={{
            background: 'none',
            border: 'none',
            fontSize: 22,
            cursor: 'pointer',
            color: T600,
            lineHeight: 1,
            padding: '2px 4px',
          }}
        >
          ←
        </button>
        <h1
          style={{
            fontFamily: 'Syne,sans-serif',
            fontSize: 18,
            fontWeight: 800,
            color: T900,
          }}
        >
          {editing ? 'Edit Goal' : 'New Goal'}
        </h1>
      </div>

      <div
        style={{
          padding: '28px 20px',
          maxWidth: 560,
          margin: '0 auto',
          display: 'flex',
          flexDirection: 'column',
          gap: 24,
        }}
      >
        {!editing && (
          <div
            style={{
              padding: '13px 15px',
              background: CANVAS,
              borderRadius: 8,
              borderLeft: `3px solid ${RED}`,
            }}
          >
            <p style={{ fontSize: 13, color: T600, lineHeight: 1.6 }}>
              <strong style={{ color: T900 }}>One rule:</strong> your goal must
              involve at least one colleague — it shouldn't be something you can
              do entirely alone.
            </p>
          </div>
        )}

        <div>
          <label
            style={{
              display: 'block',
              fontSize: 11,
              fontWeight: 600,
              color: T400,
              letterSpacing: '.08em',
              textTransform: 'uppercase',
              marginBottom: 8,
            }}
          >
            Goal title
          </label>
          <input
            value={form.title}
            onChange={(e) => set('title', e.target.value)}
            placeholder="e.g. Get better at presenting data insights"
            style={fStyle(errors.title)}
            onFocus={(e) =>
              (e.target.style.borderColor = errors.title ? RED : '#999')
            }
            onBlur={(e) =>
              (e.target.style.borderColor = errors.title ? RED : BORDER)
            }
          />
          {errors.title && (
            <p style={{ fontSize: 12, color: RED, marginTop: 5 }}>
              {errors.title}
            </p>
          )}
        </div>

        <div>
          <label
            style={{
              display: 'block',
              fontSize: 11,
              fontWeight: 600,
              color: T400,
              letterSpacing: '.08em',
              textTransform: 'uppercase',
              marginBottom: 8,
            }}
          >
            What do you want to achieve?
          </label>
          <textarea
            value={form.description}
            onChange={(e) => set('description', e.target.value)}
            placeholder="Describe your goal and who you're looking for. Be specific — it helps colleagues decide if they can contribute."
            rows={5}
            style={{
              ...fStyle(errors.description),
              resize: 'vertical',
              lineHeight: 1.65,
            }}
            onFocus={(e) =>
              (e.target.style.borderColor = errors.description ? RED : '#999')
            }
            onBlur={(e) =>
              (e.target.style.borderColor = errors.description ? RED : BORDER)
            }
          />
          {errors.description && (
            <p style={{ fontSize: 12, color: RED, marginTop: 5 }}>
              {errors.description}
            </p>
          )}
        </div>

        <div>
          <label
            style={{
              display: 'block',
              fontSize: 11,
              fontWeight: 600,
              color: T400,
              letterSpacing: '.08em',
              textTransform: 'uppercase',
              marginBottom: 10,
            }}
          >
            Category
          </label>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(2,1fr)',
              gap: 8,
            }}
          >
            {CATS.map((c) => {
              const active = form.category === c;
              const cc = CAT_COLOR[c] || RED;
              return (
                <button
                  key={c}
                  onClick={() => set('category', c)}
                  style={{
                    padding: '10px 12px',
                    borderRadius: 8,
                    textAlign: 'left',
                    cursor: 'pointer',
                    transition: 'all .15s',
                    border: `1.5px solid ${active ? cc : BORDER}`,
                    background: active ? cc + '12' : WHITE,
                    color: active ? cc : T600,
                    fontSize: 13,
                    fontWeight: active ? 600 : 400,
                  }}
                >
                  {c}
                </button>
              );
            })}
          </div>
          {errors.category && (
            <p style={{ fontSize: 12, color: RED, marginTop: 8 }}>
              {errors.category}
            </p>
          )}
        </div>

        <button
          onClick={submit}
          disabled={busy}
          style={{
            padding: '13px',
            background: RED,
            color: '#fff',
            border: 'none',
            borderRadius: 8,
            fontSize: 15,
            fontWeight: 600,
            cursor: busy ? 'not-allowed' : 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            opacity: busy ? 0.7 : 1,
            transition: 'background .15s',
          }}
          onMouseEnter={(e) => {
            if (!busy) e.currentTarget.style.background = RED_H;
          }}
          onMouseLeave={(e) => (e.currentTarget.style.background = RED)}
        >
          {busy ? <Spinner /> : editing ? 'Save changes →' : 'Publish goal →'}
        </button>
      </div>
    </div>
  );
}

/* ─── WALL ───────────────────────────────────────── */
function Wall({ goals, me, loading, onSupport, onEdit, onStatusChange }) {
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('All');
  const [st, setSt] = useState('All');

  const shown = useMemo(
    () =>
      goals.filter((g) => {
        const lq = q.toLowerCase();
        const mq =
          !q ||
          g.title.toLowerCase().includes(lq) ||
          g.description.toLowerCase().includes(lq) ||
          g.created_by.toLowerCase().includes(lq);
        return (
          mq &&
          (cat === 'All' || g.category === cat) &&
          (st === 'All' || g.status === st)
        );
      }),
    [goals, q, cat, st]
  );

  const usedCats = [...new Set(goals.map((g) => g.category))].sort();
  const totalCollabs = goals.reduce(
    (a, g) => a + (g.supporters || []).length,
    0
  );

  return (
    <div style={{ paddingBottom: 80 }}>
      <div
        style={{
          background: WHITE,
          borderBottom: `1px solid ${BORDER}`,
          position: 'sticky',
          top: 0,
          zIndex: 50,
        }}
      >
        <div
          style={{
            padding: '16px 20px 12px',
            display: 'flex',
            alignItems: 'baseline',
            justifyContent: 'space-between',
          }}
        >
          <div>
            <h1
              style={{
                fontFamily: 'Syne,sans-serif',
                fontSize: 20,
                fontWeight: 800,
                color: T900,
                letterSpacing: '-.5px',
              }}
            >
              Goal Wall
            </h1>
            <p style={{ fontSize: 12, color: T400, marginTop: 2 }}>
              {loading
                ? 'Loading…'
                : `${goals.length} goals · ${totalCollabs} helper${
                    totalCollabs !== 1 ? 's' : ''
                  } · Hi ${me.split(' ')[0]} 👋`}
            </p>
          </div>
          {/* live indicator */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            <span
              style={{
                width: 6,
                height: 6,
                borderRadius: '50%',
                background: '#10B981',
                display: 'inline-block',
                animation: 'pulse 2s ease infinite',
              }}
            />
            <span style={{ fontSize: 11, color: T400 }}>Live</span>
          </div>
        </div>

        <div style={{ padding: '0 16px 10px', position: 'relative' }}>
          <span
            style={{
              position: 'absolute',
              left: 27,
              top: '50%',
              transform: 'translateY(-65%)',
              color: T400,
              fontSize: 14,
              pointerEvents: 'none',
            }}
          >
            ⌕
          </span>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search goals or people…"
            style={{
              width: '100%',
              padding: '9px 12px 9px 34px',
              border: `1px solid ${BORDER}`,
              borderRadius: 8,
              fontSize: 13,
              color: T900,
              background: CANVAS,
              outline: 'none',
              transition: 'border .15s',
            }}
            onFocus={(e) => (e.target.style.borderColor = '#999')}
            onBlur={(e) => (e.target.style.borderColor = BORDER)}
          />
          {q && (
            <button
              onClick={() => setQ('')}
              style={{
                position: 'absolute',
                right: 26,
                top: '50%',
                transform: 'translateY(-65%)',
                background: 'none',
                border: 'none',
                color: T400,
                cursor: 'pointer',
                fontSize: 16,
              }}
            >
              ×
            </button>
          )}
        </div>

        <div
          style={{
            display: 'flex',
            gap: 6,
            padding: '0 16px 10px',
            overflowX: 'auto',
            scrollbarWidth: 'none',
          }}
        >
          {['All', 'Open', 'In Progress', 'Completed'].map((s) => (
            <button
              key={s}
              onClick={() => setSt(s)}
              style={{
                padding: '5px 13px',
                borderRadius: 99,
                fontSize: 12,
                fontWeight: st === s ? 600 : 400,
                border: `1px solid ${st === s ? T900 : BORDER}`,
                background: st === s ? T900 : WHITE,
                color: st === s ? '#fff' : T600,
                cursor: 'pointer',
                transition: 'all .15s',
                whiteSpace: 'nowrap',
              }}
            >
              {s === 'All'
                ? `All (${goals.length})`
                : s === 'Open'
                ? `Open (${goals.filter((g) => g.status === 'Open').length})`
                : s === 'In Progress'
                ? `In Progress (${
                    goals.filter((g) => g.status === 'In Progress').length
                  })`
                : `Completed (${
                    goals.filter((g) => g.status === 'Completed').length
                  })`}
            </button>
          ))}
        </div>

        <div
          style={{
            display: 'flex',
            gap: 6,
            padding: '0 16px 12px',
            overflowX: 'auto',
            scrollbarWidth: 'none',
          }}
        >
          <button
            onClick={() => setCat('All')}
            style={{
              padding: '5px 13px',
              borderRadius: 99,
              fontSize: 12,
              fontWeight: cat === 'All' ? 600 : 400,
              border: `1px solid ${cat === 'All' ? RED : BORDER}`,
              background: cat === 'All' ? RED : WHITE,
              color: cat === 'All' ? '#fff' : T600,
              cursor: 'pointer',
              transition: 'all .15s',
              whiteSpace: 'nowrap',
            }}
          >
            All topics
          </button>
          {usedCats.map((c) => {
            const active = cat === c,
              cc = CAT_COLOR[c] || RED;
            return (
              <button
                key={c}
                onClick={() => setCat(c)}
                style={{
                  padding: '5px 13px',
                  borderRadius: 99,
                  fontSize: 12,
                  fontWeight: active ? 600 : 400,
                  border: `1px solid ${active ? cc : BORDER}`,
                  background: active ? cc : WHITE,
                  color: active ? '#fff' : T600,
                  cursor: 'pointer',
                  transition: 'all .15s',
                  whiteSpace: 'nowrap',
                }}
              >
                {c}
              </button>
            );
          })}
        </div>
      </div>

      <div
        style={{
          padding: '16px',
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill,minmax(300px,1fr))',
          gap: 12,
        }}
      >
        {loading ? (
          [0, 1, 2, 3].map((i) => <SkeletonCard key={i} />)
        ) : shown.length === 0 ? (
          <div
            style={{
              gridColumn: '1/-1',
              textAlign: 'center',
              padding: '60px 20px',
            }}
          >
            <p style={{ fontSize: 32, marginBottom: 12 }}>🔍</p>
            <p style={{ fontSize: 15, color: T600 }}>
              No goals found — try a different search.
            </p>
          </div>
        ) : (
          shown.map((g, i) => (
            <div
              key={g.id}
              style={{ animation: `up .3s ${i * 0.03}s ease both`, opacity: 0 }}
            >
              <GoalCard
                goal={g}
                me={me}
                onSupport={onSupport}
                onEdit={onEdit}
                onStatusChange={onStatusChange}
              />
            </div>
          ))
        )}
      </div>
    </div>
  );
}

/* ─── SCOREBOARD ─────────────────────────────────── */
function Scoreboard({ goals, me }) {
  const board = useMemo(() => calcBoard(goals), [goals]);
  const medals = ['🥇', '🥈', '🥉'];
  return (
    <div style={{ paddingBottom: 80 }}>
      <div style={{ padding: '24px 20px 20px' }}>
        <p
          style={{
            fontSize: 11,
            fontWeight: 600,
            color: T400,
            letterSpacing: '.08em',
            textTransform: 'uppercase',
            marginBottom: 6,
          }}
        >
          AFE 2026
        </p>
        <h1
          style={{
            fontFamily: 'Syne,sans-serif',
            fontSize: 26,
            fontWeight: 800,
            color: T900,
            letterSpacing: '-.5px',
            marginBottom: 4,
          }}
        >
          Scoreboard
        </h1>
        <p
          style={{
            fontSize: 13,
            color: T600,
            marginBottom: 24,
            lineHeight: 1.6,
          }}
        >
          Most collaborative participants.
        </p>
        <div
          style={{
            display: 'flex',
            gap: 8,
            marginBottom: 28,
            flexWrap: 'wrap',
          }}
        >
          {[
            ['Create goal', '10 pts'],
            ['Support someone', '5 pts'],
            ['Complete', '20 pts'],
          ].map(([l, p]) => (
            <div
              key={l}
              style={{
                padding: '9px 13px',
                border: `1px solid ${BORDER}`,
                borderRadius: 8,
                background: WHITE,
              }}
            >
              <p
                style={{
                  fontSize: 10,
                  color: T400,
                  marginBottom: 2,
                  letterSpacing: '.05em',
                  textTransform: 'uppercase',
                }}
              >
                {l}
              </p>
              <p style={{ fontSize: 15, fontWeight: 700, color: RED }}>{p}</p>
            </div>
          ))}
        </div>
      </div>
      <div
        style={{
          padding: '0 16px',
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
        }}
      >
        {board.map((e, i) => {
          const isMe = e.name === me;
          return (
            <div
              key={e.name}
              style={{
                background: isMe ? RED : WHITE,
                border: `1px solid ${isMe ? RED : BORDER}`,
                borderRadius: 10,
                padding: '14px 16px',
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                animation: `up .3s ${i * 0.04}s ease both`,
                opacity: 0,
              }}
            >
              <span
                style={{
                  fontSize: i < 3 ? 18 : 13,
                  width: 28,
                  textAlign: 'center',
                  flexShrink: 0,
                  color: isMe ? 'rgba(255,255,255,.6)' : T400,
                }}
              >
                {i < 3 ? medals[i] : `#${i + 1}`}
              </span>
              <Avatar name={e.name} size={36} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <p
                  style={{
                    fontSize: 14,
                    fontWeight: 600,
                    color: isMe ? '#fff' : T900,
                  }}
                >
                  {e.name}
                </p>
                <p
                  style={{
                    fontSize: 12,
                    color: isMe ? 'rgba(255,255,255,.5)' : T400,
                  }}
                >
                  {goals.filter((g) => g.created_by === e.name).length} goal
                  {goals.filter((g) => g.created_by === e.name).length !== 1
                    ? 's'
                    : ''}{' '}
                  ·{' '}
                  {goals.reduce(
                    (a, g) =>
                      a + (g.supporters || []).includes(e.name) ? 1 : 0,
                    0
                  )}{' '}
                  supported
                </p>
              </div>
              <div style={{ textAlign: 'right', flexShrink: 0 }}>
                <p
                  style={{
                    fontFamily: 'Syne,sans-serif',
                    fontSize: 26,
                    fontWeight: 800,
                    color: isMe ? '#fff' : T900,
                    letterSpacing: '-1px',
                    lineHeight: 1,
                  }}
                >
                  {e.pts}
                </p>
                <p
                  style={{
                    fontSize: 10,
                    color: isMe ? 'rgba(255,255,255,.4)' : T400,
                    textTransform: 'uppercase',
                    letterSpacing: '.06em',
                  }}
                >
                  pts
                </p>
              </div>
            </div>
          );
        })}
        {board.length === 0 && (
          <div style={{ textAlign: 'center', padding: '60px 20px' }}>
            <p style={{ fontSize: 32, marginBottom: 12 }}>🏅</p>
            <p style={{ fontSize: 15, color: T600 }}>
              Create or support a goal to appear here.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

/* ─── DASHBOARD ──────────────────────────────────── */
function Dashboard({ goals }) {
  const total = goals.length;
  const collabs = goals.reduce((a, g) => a + (g.supporters || []).length, 0);
  const done = goals.filter((g) => g.status === 'Completed').length;
  const board = useMemo(() => calcBoard(goals), [goals]);
  const recent = [...goals]
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
    .slice(0, 6);
  const catCount = useMemo(() => {
    const m = {};
    goals.forEach((g) => {
      m[g.category] = (m[g.category] || 0) + 1;
    });
    return Object.entries(m)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);
  }, [goals]);
  const maxC = Math.max(...catCount.map(([, n]) => n), 1);

  return (
    <div
      style={{
        background: '#0D0D0F',
        minHeight: '100vh',
        color: '#fff',
        paddingBottom: 80,
      }}
    >
      <div
        style={{
          padding: '24px 20px 20px',
          borderBottom: '1px solid rgba(255,255,255,.07)',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            marginBottom: 8,
          }}
        >
          <span
            style={{
              width: 7,
              height: 7,
              borderRadius: '50%',
              background: '#10B981',
              display: 'inline-block',
              animation: 'pulse 2s ease infinite',
            }}
          />
          <span
            style={{
              fontSize: 11,
              color: 'rgba(255,255,255,.3)',
              letterSpacing: '.1em',
              textTransform: 'uppercase',
            }}
          >
            LIVE
          </span>
        </div>
        <h1
          style={{
            fontFamily: 'Syne,sans-serif',
            fontSize: 24,
            fontWeight: 800,
            letterSpacing: '-.5px',
            marginBottom: 2,
          }}
        >
          AFE 2026 Attack Mode
        </h1>
        <p style={{ fontSize: 13, color: 'rgba(255,255,255,.3)' }}>
          Conference dashboard
        </p>
      </div>
      <div
        style={{
          padding: '20px',
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
        }}
      >
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3,1fr)',
            gap: 10,
          }}
        >
          {[
            [total, 'Goals', '🎯'],
            [collabs, 'Helpers', '🤝'],
            [done, 'Done', '✅'],
          ].map(([v, l, ic]) => (
            <div
              key={l}
              style={{
                background: 'rgba(255,255,255,.05)',
                border: '1px solid rgba(255,255,255,.06)',
                borderRadius: 10,
                padding: '16px 12px',
                textAlign: 'center',
              }}
            >
              <div style={{ fontSize: 20, marginBottom: 6 }}>{ic}</div>
              <div
                style={{
                  fontFamily: 'Syne,sans-serif',
                  fontSize: 34,
                  fontWeight: 800,
                  color: '#fff',
                  letterSpacing: '-1px',
                  lineHeight: 1,
                }}
              >
                {v}
              </div>
              <div
                style={{
                  fontSize: 11,
                  color: 'rgba(255,255,255,.3)',
                  marginTop: 4,
                  textTransform: 'uppercase',
                  letterSpacing: '.05em',
                }}
              >
                {l}
              </div>
            </div>
          ))}
        </div>
        <div
          style={{
            background: 'rgba(255,255,255,.04)',
            border: '1px solid rgba(255,255,255,.06)',
            borderRadius: 10,
            padding: '18px',
          }}
        >
          <p
            style={{
              fontSize: 11,
              color: 'rgba(255,255,255,.3)',
              letterSpacing: '.08em',
              textTransform: 'uppercase',
              marginBottom: 16,
            }}
          >
            Top Categories
          </p>
          {catCount.map(([cat, count]) => (
            <div key={cat} style={{ marginBottom: 12 }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  marginBottom: 5,
                }}
              >
                <span style={{ fontSize: 13, color: 'rgba(255,255,255,.6)' }}>
                  {cat}
                </span>
                <span style={{ fontSize: 13, fontWeight: 700, color: '#fff' }}>
                  {count}
                </span>
              </div>
              <div
                style={{
                  height: 4,
                  background: 'rgba(255,255,255,.06)',
                  borderRadius: 99,
                }}
              >
                <div
                  style={{
                    height: '100%',
                    borderRadius: 99,
                    background: CAT_COLOR[cat] || RED,
                    width: `${(count / maxC) * 100}%`,
                    transition: 'width .6s ease',
                  }}
                />
              </div>
            </div>
          ))}
        </div>
        <div
          style={{
            background: 'rgba(255,255,255,.04)',
            border: '1px solid rgba(255,255,255,.06)',
            borderRadius: 10,
            padding: '18px',
          }}
        >
          <p
            style={{
              fontSize: 11,
              color: 'rgba(255,255,255,.3)',
              letterSpacing: '.08em',
              textTransform: 'uppercase',
              marginBottom: 16,
            }}
          >
            🏆 Top Collaborators
          </p>
          {board.slice(0, 5).map((e, i) => (
            <div
              key={e.name}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                marginBottom: i < 4 ? 12 : 0,
              }}
            >
              <span
                style={{
                  fontSize: 15,
                  width: 22,
                  textAlign: 'center',
                  color: 'rgba(255,255,255,.35)',
                }}
              >
                {i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `${i + 1}.`}
              </span>
              <Avatar name={e.name} size={30} />
              <p
                style={{
                  flex: 1,
                  fontSize: 13,
                  color: 'rgba(255,255,255,.7)',
                  fontWeight: 500,
                }}
              >
                {e.name}
              </p>
              <span
                style={{
                  fontFamily: 'Syne,sans-serif',
                  fontSize: 18,
                  fontWeight: 800,
                  color: RED,
                }}
              >
                {e.pts}
              </span>
            </div>
          ))}
        </div>
        <div
          style={{
            background: 'rgba(255,255,255,.04)',
            border: '1px solid rgba(255,255,255,.06)',
            borderRadius: 10,
            padding: '18px',
          }}
        >
          <p
            style={{
              fontSize: 11,
              color: 'rgba(255,255,255,.3)',
              letterSpacing: '.08em',
              textTransform: 'uppercase',
              marginBottom: 16,
            }}
          >
            ⚡ Latest Goals
          </p>
          {recent.map((g, i) => (
            <div
              key={g.id}
              style={{
                display: 'flex',
                gap: 10,
                alignItems: 'center',
                paddingBottom: i < recent.length - 1 ? 12 : 0,
                marginBottom: i < recent.length - 1 ? 12 : 0,
                borderBottom:
                  i < recent.length - 1
                    ? '1px solid rgba(255,255,255,.05)'
                    : 'none',
              }}
            >
              <Avatar name={g.created_by} size={28} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <p
                  style={{
                    fontSize: 13,
                    color: 'rgba(255,255,255,.8)',
                    fontWeight: 500,
                    marginBottom: 2,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {g.title}
                </p>
                <p style={{ fontSize: 11, color: 'rgba(255,255,255,.28)' }}>
                  {g.created_by.split(' ')[0]} · {ago(g.created_at)}
                </p>
              </div>
              <StatusPill status={g.status} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ─── PROFILE ────────────────────────────────────── */
function Profile({ goals, me, onSupport, onEdit, onStatusChange, onLogout }) {
  const mine = goals.filter((g) => g.created_by === me);
  const helping = goals.filter(
    (g) => (g.supporters || []).includes(me) && g.created_by !== me
  );
  const board = useMemo(() => calcBoard(goals), [goals]);
  const rank = board.findIndex((e) => e.name === me) + 1;
  const pts = board.find((e) => e.name === me)?.pts || 0;
  const [tab, setTab] = useState('mine');

  return (
    <div style={{ paddingBottom: 80 }}>
      <div
        style={{
          padding: '24px 20px 20px',
          background: WHITE,
          borderBottom: `1px solid ${BORDER}`,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 14,
            marginBottom: 20,
          }}
        >
          <Avatar
            name={me}
            size={50}
            style={{ boxShadow: `0 0 0 3px ${RED}25` }}
          />
          <div style={{ flex: 1 }}>
            <h2
              style={{
                fontFamily: 'Syne,sans-serif',
                fontSize: 20,
                fontWeight: 800,
                color: T900,
                marginBottom: 3,
              }}
            >
              {me}
            </h2>
            <p style={{ fontSize: 13, color: T400 }}>
              AFE 2026 · Rank #{rank || '–'}
            </p>
          </div>
          <button
            onClick={onLogout}
            style={{
              padding: '8px 12px',
              border: `1px solid ${BORDER}`,
              borderRadius: 7,
              background: WHITE,
              fontSize: 12,
              color: T600,
              cursor: 'pointer',
            }}
          >
            Sign out
          </button>
        </div>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(4,1fr)',
            gap: 8,
          }}
        >
          {[
            [mine.length, 'Goals'],
            [helping.length, 'Helping'],
            [
              mine.reduce((a, g) => a + (g.supporters || []).length, 0),
              'Helpers',
            ],
            [pts, 'Points'],
          ].map(([v, l]) => (
            <div
              key={l}
              style={{
                textAlign: 'center',
                padding: '12px 6px',
                background: CANVAS,
                borderRadius: 8,
                border: `1px solid ${BORDER}`,
              }}
            >
              <div
                style={{
                  fontFamily: 'Syne,sans-serif',
                  fontSize: 22,
                  fontWeight: 800,
                  color: T900,
                }}
              >
                {v}
              </div>
              <div style={{ fontSize: 11, color: T400, marginTop: 2 }}>{l}</div>
            </div>
          ))}
        </div>
      </div>
      <div
        style={{
          background: WHITE,
          borderBottom: `1px solid ${BORDER}`,
          display: 'flex',
          padding: '0 20px',
        }}
      >
        {[
          ['mine', `My Goals (${mine.length})`],
          ['helping', `Supporting (${helping.length})`],
        ].map(([id, label]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            style={{
              padding: '13px 4px',
              marginRight: 20,
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              fontSize: 13,
              fontWeight: 600,
              color: tab === id ? T900 : T400,
              borderBottom:
                tab === id ? `2px solid ${RED}` : '2px solid transparent',
              transition: 'all .15s',
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <div
        style={{
          padding: '16px',
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
        }}
      >
        {tab === 'mine' &&
          (mine.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '60px 20px' }}>
              <p style={{ fontSize: 32, marginBottom: 12 }}>🎯</p>
              <p style={{ fontSize: 15, color: T600 }}>
                No goals yet. Tap + to create yours.
              </p>
            </div>
          ) : (
            mine.map((g) => (
              <GoalCard
                key={g.id}
                goal={g}
                me={me}
                onSupport={onSupport}
                onEdit={onEdit}
                onStatusChange={onStatusChange}
              />
            ))
          ))}
        {tab === 'helping' &&
          (helping.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '60px 20px' }}>
              <p style={{ fontSize: 32, marginBottom: 12 }}>🙋</p>
              <p style={{ fontSize: 15, color: T600 }}>
                Go to the Goal Wall and find someone to help.
              </p>
            </div>
          ) : (
            helping.map((g) => (
              <GoalCard
                key={g.id}
                goal={g}
                me={me}
                onSupport={onSupport}
                onEdit={onEdit}
                onStatusChange={onStatusChange}
              />
            ))
          ))}
      </div>
    </div>
  );
}

/* ─── NAV ICONS (SVG) ────────────────────────────── */
const NavIcon = ({ id, active }) => {
  const c = active ? RED : T400;
  if (id === 'wall')
    return (
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        stroke={c}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <rect x="3" y="3" width="7" height="7" rx="1" />
        <rect x="14" y="3" width="7" height="7" rx="1" />
        <rect x="3" y="14" width="7" height="7" rx="1" />
        <rect x="14" y="14" width="7" height="7" rx="1" />
      </svg>
    );
  if (id === 'board')
    return (
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        stroke={c}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
      </svg>
    );
  if (id === 'dash')
    return (
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        stroke={c}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <circle cx="12" cy="12" r="2" />
        <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" />
      </svg>
    );
  if (id === 'me')
    return (
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        stroke={c}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <circle cx="12" cy="8" r="4" />
        <path d="M4 20c0-4 3.6-7 8-7s8 3 8 7" />
      </svg>
    );
  return null;
};

/* ─── NAV ────────────────────────────────────────── */
function Nav({ view, set }) {
  const tabs = [
    { id: 'wall', label: 'Goals' },
    { id: 'new', label: 'New' },
    { id: 'board', label: 'Scores' },
    { id: 'dash', label: 'Live' },
    { id: 'me', label: 'Profile' },
  ];
  return (
    <div
      style={{
        position: 'fixed',
        bottom: 0,
        left: 0,
        right: 0,
        background: WHITE,
        borderTop: `1px solid ${BORDER}`,
        display: 'flex',
        zIndex: 100,
        boxShadow: '0 -2px 20px rgba(0,0,0,.08)',
        paddingBottom: 'env(safe-area-inset-bottom,0)',
      }}
    >
      {tabs.map((tab) => {
        const active = view === tab.id;
        if (tab.id === 'new')
          return (
            <button
              key="new"
              onClick={() => set('new')}
              style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                border: 'none',
                background: 'none',
                cursor: 'pointer',
                padding: '10px 4px 13px',
              }}
            >
              <div
                style={{
                  width: 42,
                  height: 42,
                  borderRadius: 12,
                  background: RED,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#fff',
                  fontSize: 28,
                  fontWeight: 200,
                  boxShadow: `0 4px 14px ${RED}45`,
                  marginBottom: 4,
                  transition: 'transform .15s',
                }}
                onMouseEnter={(e) =>
                  (e.currentTarget.style.transform = 'scale(1.06)')
                }
                onMouseLeave={(e) =>
                  (e.currentTarget.style.transform = 'scale(1)')
                }
              >
                +
              </div>
              <span style={{ fontSize: 13, fontWeight: 600, color: T600 }}>
                New
              </span>
            </button>
          );
        return (
          <button
            key={tab.id}
            onClick={() => set(tab.id)}
            style={{
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 4,
              padding: '12px 4px 13px',
              border: 'none',
              background: 'none',
              cursor: 'pointer',
              color: active ? RED : T600,
              transition: 'color .15s',
              position: 'relative',
            }}
          >
            {active && (
              <div
                style={{
                  position: 'absolute',
                  top: 0,
                  left: '50%',
                  transform: 'translateX(-50%)',
                  width: 24,
                  height: 2.5,
                  background: RED,
                  borderRadius: 99,
                }}
              />
            )}
            <NavIcon id={tab.id} active={active} />
            <span style={{ fontSize: 13, fontWeight: active ? 700 : 500 }}>
              {tab.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/* ─── APP ROOT ───────────────────────────────────── */
export default function App() {
  const [me, setMe] = useState(() => getUser());
  const [goals, setGoals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState('wall');
  const [editing, setEditing] = useState(null);
  const [toasts, setToasts] = useState([]);
  const timers = useRef({});

  // ── Load initial data ──────────────────────────
  useEffect(() => {
    if (!me) return;
    setLoading(true);
    fetchGoals().then((data) => {
      setGoals(data);
      setLoading(false);
      // First-time user: no goals yet → send straight to goal creation
      const hasMyGoal = data.some((g) => g.created_by === me);
      if (!hasMyGoal) setView('new');
    });
  }, [me]);

  // ── Real-time subscription ─────────────────────
  useEffect(() => {
    if (!me) return;

    const channel = supabase
      .channel('afe-realtime')
      // New goal inserted
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'goals' },
        (payload) => {
          setGoals((prev) => {
            if (prev.find((g) => g.id === payload.new.id)) return prev;
            return [{ ...payload.new, supporters: [] }, ...prev];
          });
        }
      )
      // Goal updated (status, title, description)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'goals' },
        (payload) => {
          setGoals((prev) =>
            prev.map((g) =>
              g.id === payload.new.id
                ? { ...payload.new, supporters: g.supporters }
                : g
            )
          );
          // Celebrate completions
          if (
            payload.new.status === 'Completed' &&
            payload.old.status !== 'Completed'
          ) {
            toast({
              celebrate: true,
              title: '🎉 Goal completed!',
              msg: `${payload.new.created_by} just completed: "${payload.new.title}"`,
            });
          }
        }
      )
      // Supporter added
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'supporters' },
        (payload) => {
          setGoals((prev) =>
            prev.map((g) =>
              g.id === payload.new.goal_id
                ? {
                    ...g,
                    supporters: [
                      ...new Set([
                        ...(g.supporters || []),
                        payload.new.user_name,
                      ]),
                    ],
                  }
                : g
            )
          );
        }
      )
      // Supporter removed
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'supporters' },
        (payload) => {
          setGoals((prev) =>
            prev.map((g) =>
              g.id === payload.old.goal_id
                ? {
                    ...g,
                    supporters: (g.supporters || []).filter(
                      (s) => s !== payload.old.user_name
                    ),
                  }
                : g
            )
          );
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [me]);

  // ── Toast helpers ──────────────────────────────
  const toast = useCallback(({ celebrate = false, title, msg }) => {
    const id = Math.random().toString(36).slice(2);
    setToasts((t) => [...t, { id, celebrate, title, msg }]);
    timers.current[id] = setTimeout(() => {
      setToasts((t) => t.filter((x) => x.id !== id));
      delete timers.current[id];
    }, 4500);
  }, []);

  const dismiss = (id) => {
    setToasts((t) => t.filter((x) => x.id !== id));
    clearTimeout(timers.current[id]);
  };

  // ── Actions ────────────────────────────────────
  const handleSupport = useCallback(
    async (goalId, alreadyHelping) => {
      // Optimistic update
      setGoals((prev) =>
        prev.map((g) => {
          if (g.id !== goalId) return g;
          const supporters = alreadyHelping
            ? (g.supporters || []).filter((s) => s !== me)
            : [...new Set([...(g.supporters || []), me])];
          return { ...g, supporters };
        })
      );
      if (!alreadyHelping) {
        await addSupporter(goalId, me);
        toast({
          title: "You're now supporting this!",
          msg: '+5 pts added to your score',
        });
      } else {
        await removeSupporter(goalId, me);
      }
    },
    [me, toast]
  );

  const handleStatus = useCallback(async (goalId, status) => {
    // Optimistic update
    setGoals((prev) =>
      prev.map((g) => (g.id === goalId ? { ...g, status } : g))
    );
    await updateGoalFields(goalId, { status });
    // Toast fired by realtime UPDATE event to avoid double-toasting
  }, []);

  const handleCreate = useCallback(
    async (fields) => {
      const g = await insertGoal({ ...fields, createdBy: me });
      if (g) {
        // Realtime INSERT will add it to the wall; show toast immediately
        toast({
          title: 'Goal published!',
          msg: `"${fields.title}" is live · +10 pts`,
        });
        setView('wall');
      }
    },
    [me, toast]
  );

  const handleEdit = useCallback((goal) => {
    setEditing(goal);
    setView('edit');
  }, []);
  const handleSave = useCallback(
    async (fields) => {
      if (!editing) return;
      setGoals((prev) =>
        prev.map((g) => (g.id === editing.id ? { ...g, ...fields } : g))
      );
      await updateGoalFields(editing.id, {
        title: fields.title,
        description: fields.description,
        category: fields.category,
      });
      toast({ title: 'Goal updated.', msg: `"${fields.title}" saved` });
      setEditing(null);
      setView('me');
    },
    [editing, toast]
  );

  const logout = () => {
    removeUser();
    setMe(null);
    setGoals([]);
    setView('wall');
  };

  // ── Not logged in ──────────────────────────────
  if (!me)
    return (
      <>
        <style>{G}</style>
        <Login
          onLogin={(n) => {
            saveUser(n);
            setMe(n);
          }}
        />
        <Toasts list={toasts} remove={dismiss} />
      </>
    );

  const showNav = view !== 'new' && view !== 'edit';

  const AppBar = (
    <div
      style={{
        background: WHITE,
        borderBottom: `1px solid ${BORDER}`,
        padding: '13px 20px',
        position: 'sticky',
        top: 0,
        zIndex: 60,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
      }}
    >
      <span
        style={{
          fontFamily: 'Syne,sans-serif',
          fontSize: 17,
          fontWeight: 800,
          color: T900,
          letterSpacing: '-.5px',
        }}
      >
        Attack<span style={{ color: RED }}>Mode</span>
        <span
          style={{
            fontSize: 11,
            fontWeight: 400,
            color: T400,
            marginLeft: 8,
            letterSpacing: '.02em',
          }}
        >
          AFE 2026
        </span>
      </span>
      <button
        onClick={() => setView('me')}
        style={{ background: 'none', border: 'none', cursor: 'pointer' }}
      >
        <Avatar name={me} size={30} />
      </button>
    </div>
  );

  return (
    <>
      <style>{G}</style>
      <Toasts list={toasts} remove={dismiss} />
      {showNav && AppBar}
      {view === 'wall' && (
        <Wall
          goals={goals}
          me={me}
          loading={loading}
          onSupport={handleSupport}
          onEdit={handleEdit}
          onStatusChange={handleStatus}
        />
      )}
      {view === 'new' && (
        <GoalForm
          me={me}
          onSave={handleCreate}
          onCancel={() => setView('wall')}
        />
      )}
      {view === 'edit' && editing && (
        <GoalForm
          me={me}
          initial={editing}
          onSave={handleSave}
          onCancel={() => {
            setEditing(null);
            setView('me');
          }}
        />
      )}
      {view === 'board' && <Scoreboard goals={goals} me={me} />}
      {view === 'dash' && <Dashboard goals={goals} />}
      {view === 'me' && (
        <Profile
          goals={goals}
          me={me}
          onSupport={handleSupport}
          onEdit={handleEdit}
          onStatusChange={handleStatus}
          onLogout={logout}
        />
      )}
      {showNav && <Nav view={view} set={setView} />}
    </>
  );
}
