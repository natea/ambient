import React from "react";
import { Audio } from "@remotion/media";
import {
  AbsoluteFill,
  Sequence,
  interpolate,
  staticFile,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";

// ---------- Look ----------

const C = {
  bg: "#F6F4EF",
  ink: "#1B2230",
  muted: "#5B6472",
  line: "#DDD8CC",
  card: "#FFFFFF",
  accent: "#0F7B6C",
  accentSoft: "#DDF0EB",
  off: "#B4AFA3",
  offSoft: "#ECE9E2",
};

const FONT =
  '"SF Pro Display", "SF Pro Text", -apple-system, "Helvetica Neue", Helvetica, Arial, sans-serif';

// ---------- Timing (frames at 30 fps) ----------

const T = {
  title: 90,
  probA: 180,
  probB: 210,
  step: 150,
  overview: 180,
  privacy: 240,
  close: 150,
};

const STEPS = [
  "Harvest",
  "Extracts",
  "Packet",
  "Import",
  "Review",
  "Share",
  "Synthesis",
];

export const TOTAL_FRAMES =
  T.title +
  T.probA +
  T.probB +
  T.step * STEPS.length +
  T.overview +
  T.privacy +
  T.close;

// ---------- Helpers ----------

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

const useAppear = (delay = 0, duration = 20) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return spring({
    frame: frame - delay,
    fps,
    config: { damping: 200 },
    durationInFrames: duration,
  });
};

const rise = (p: number, dist = 28): React.CSSProperties => ({
  opacity: p,
  transform: `translateY(${(1 - p) * dist}px)`,
});

const Rise: React.FC<{
  delay?: number;
  style?: React.CSSProperties;
  children: React.ReactNode;
}> = ({ delay = 0, style, children }) => {
  const p = useAppear(delay);
  return <div style={{ ...rise(p), ...style }}>{children}</div>;
};

const Scene: React.FC<{
  dur: number;
  fadeIn?: boolean;
  children: React.ReactNode;
}> = ({ dur, fadeIn = true, children }) => {
  const frame = useCurrentFrame();
  const opacity = interpolate(
    frame,
    [0, fadeIn ? 12 : 0.001, dur - 12, dur],
    [fadeIn ? 0 : 1, 1, 1, 0],
    clamp,
  );
  return (
    <AbsoluteFill
      style={{ background: C.bg, opacity, fontFamily: FONT, color: C.ink }}
    >
      {children}
    </AbsoluteFill>
  );
};

const Card: React.FC<{
  style?: React.CSSProperties;
  children: React.ReactNode;
}> = ({ style, children }) => (
  <div
    style={{
      background: C.card,
      border: `2px solid ${C.line}`,
      borderRadius: 28,
      boxShadow: "0 10px 30px rgba(27,34,48,0.06)",
      ...style,
    }}
  >
    {children}
  </div>
);

const Pill: React.FC<{
  on: boolean;
  label: string;
  style?: React.CSSProperties;
}> = ({ on, label, style }) => (
  <div
    style={{
      padding: "8px 22px",
      borderRadius: 999,
      fontSize: 30,
      fontWeight: 600,
      background: on ? C.accentSoft : C.offSoft,
      color: on ? C.accent : C.muted,
      whiteSpace: "nowrap",
      ...style,
    }}
  >
    {label}
  </div>
);

// Arrow that draws itself from left to right.
const Arrow: React.FC<{
  width: number;
  delay?: number;
  color?: string;
  style?: React.CSSProperties;
}> = ({ width, delay = 0, color = C.accent, style }) => {
  const p = useAppear(delay, 24);
  const len = width - 20;
  return (
    <svg width={width} height={40} style={style}>
      <line
        x1={4}
        y1={20}
        x2={width - 18}
        y2={20}
        stroke={color}
        strokeWidth={6}
        strokeLinecap="round"
        strokeDasharray={len}
        strokeDashoffset={len * (1 - p)}
      />
      <path
        d={`M ${width - 26} 8 L ${width - 6} 20 L ${width - 26} 32`}
        fill="none"
        stroke={color}
        strokeWidth={6}
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity={p > 0.9 ? 1 : 0}
      />
    </svg>
  );
};

// ---------- Icons (simple line drawings) ----------

const Icon: React.FC<{
  kind: string;
  size?: number;
  color?: string;
}> = ({ kind, size = 64, color = C.accent }) => {
  const s = {
    fill: "none",
    stroke: color,
    strokeWidth: 3.2,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };
  const paths: Record<string, React.ReactNode> = {
    chat: (
      <>
        <path {...s} d="M8 12h32a4 4 0 0 1 4 4v16a4 4 0 0 1-4 4H22l-8 7v-7H8a4 4 0 0 1-4-4V16a4 4 0 0 1 4-4z" />
        <path {...s} d="M14 22h20M14 28h12" />
      </>
    ),
    meeting: (
      <>
        <circle {...s} cx="16" cy="18" r="6" />
        <circle {...s} cx="34" cy="18" r="6" />
        <path {...s} d="M5 40c1-7 6-11 11-11s10 4 11 11M23 40c1-7 6-11 11-11s10 4 11 11" />
      </>
    ),
    calendar: (
      <>
        <rect {...s} x="6" y="10" width="36" height="32" rx="4" />
        <path {...s} d="M6 19h36M15 6v8M33 6v8M14 27h4M22 27h4M30 27h4M14 34h4M22 34h4" />
      </>
    ),
    browser: (
      <>
        <circle {...s} cx="24" cy="24" r="17" />
        <path {...s} d="M7 24h34M24 7c6 6 6 28 0 34M24 7c-6 6-6 28 0 34" />
      </>
    ),
    message: (
      <>
        <rect {...s} x="5" y="11" width="38" height="27" rx="4" />
        <path {...s} d="M6 13l18 13 18-13" />
      </>
    ),
    laptop: (
      <>
        <rect {...s} x="9" y="10" width="30" height="21" rx="3" />
        <path {...s} d="M4 38h40l-3-7H7z" />
      </>
    ),
    eye: (
      <>
        <path {...s} d="M3 24c6-10 13-15 21-15s15 5 21 15c-6 10-13 15-21 15S9 34 3 24z" />
        <circle {...s} cx="24" cy="24" r="6" />
      </>
    ),
    check: (
      <>
        <circle {...s} cx="24" cy="24" r="18" />
        <path {...s} d="M15 24l6 6 12-13" />
      </>
    ),
    lock: (
      <>
        <rect {...s} x="10" y="21" width="28" height="21" rx="4" />
        <path {...s} d="M16 21v-6a8 8 0 0 1 16 0v6" />
      </>
    ),
    person: (
      <>
        <circle {...s} cx="24" cy="17" r="8" />
        <path {...s} d="M9 42c1-9 7-14 15-14s14 5 15 14" />
      </>
    ),
  };
  return (
    <svg width={size} height={size} viewBox="0 0 48 48">
      {paths[kind]}
    </svg>
  );
};

// ---------- Shared layouts ----------

const Headline: React.FC<{
  title: string;
  sub?: string;
  top?: number;
}> = ({ title, sub, top = 120 }) => (
  <div style={{ position: "absolute", top, left: 140, right: 140 }}>
    <Rise>
      <div style={{ fontSize: 84, fontWeight: 750, letterSpacing: -1.5, lineHeight: 1.05 }}>
        {title}
      </div>
    </Rise>
    {sub ? (
      <Rise delay={8}>
        <div style={{ fontSize: 44, color: C.muted, marginTop: 22, lineHeight: 1.3, maxWidth: 1560 }}>
          {sub}
        </div>
      </Rise>
    ) : null}
  </div>
);

const Stepper: React.FC<{ active: number }> = ({ active }) => (
  <div
    style={{
      position: "absolute",
      top: 54,
      left: 140,
      right: 140,
      display: "flex",
      gap: 14,
    }}
  >
    {STEPS.map((name, i) => {
      const current = i === active;
      const done = i < active;
      return (
        <div key={name} style={{ flex: 1 }}>
          <div
            style={{
              height: 8,
              borderRadius: 4,
              background: current ? C.accent : done ? "#9FCFC4" : C.line,
            }}
          />
          <div
            style={{
              marginTop: 10,
              fontSize: 26,
              fontWeight: current ? 700 : 500,
              color: current ? C.accent : C.muted,
            }}
          >
            {i + 1}. {name}
          </div>
        </div>
      );
    })}
  </div>
);

const StepLayout: React.FC<{
  index: number;
  title: string;
  sub: string;
  children: React.ReactNode;
}> = ({ index, title, sub, children }) => (
  <>
    <Stepper active={index} />
    <Headline title={title} sub={sub} top={170} />
    <div style={{ position: "absolute", top: 450, left: 140, right: 140, bottom: 70 }}>
      {children}
    </div>
  </>
);

// ---------- Scenes ----------

const TitleScene: React.FC = () => {
  const p = useAppear(0, 30);
  const q = useAppear(14);
  const r = useAppear(24);
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", textAlign: "center" }}>
      <div style={{ ...rise(p, 20), display: "flex", alignItems: "baseline" }}>
        <div style={{ fontSize: 230, fontWeight: 800, letterSpacing: -8 }}>ambient</div>
        <div style={{ width: 44, height: 44, borderRadius: 22, background: C.accent, marginLeft: 14 }} />
      </div>
      <div style={{ ...rise(q), fontSize: 60, marginTop: 20, maxWidth: 1500, lineHeight: 1.25 }}>
        Find what your group has in common,
        <br />
        without handing over your data.
      </div>
      <div style={{ ...rise(r), fontSize: 38, marginTop: 44, color: C.muted }}>
        Open source. Runs on your own Mac.
      </div>
    </AbsoluteFill>
  );
};

const SOURCES = [
  { label: "AI chats", icon: "chat", x: 150, y: 520 },
  { label: "Meetings", icon: "meeting", x: 520, y: 720 },
  { label: "Calendar", icon: "calendar", x: 860, y: 500 },
  { label: "Browser", icon: "browser", x: 1190, y: 740 },
  { label: "Messages", icon: "message", x: 1450, y: 520 },
];

const ProblemScattered: React.FC = () => {
  const frame = useCurrentFrame();
  return (
    <>
      <Headline
        title="Your best signal is scattered."
        sub="What you are building and curious about lives in your own AI chats, meetings, calendar, browser and messages."
      />
      {SOURCES.map((s, i) => {
        const p = useAppear(18 + i * 8);
        const bob = Math.sin((frame + i * 17) / 22) * 8;
        return (
          <div
            key={s.label}
            style={{
              position: "absolute",
              left: s.x,
              top: s.y + bob,
              opacity: p,
              transform: `scale(${0.85 + 0.15 * p}) rotate(${(i % 2 ? 1 : -1) * 2}deg)`,
            }}
          >
            <Card style={{ padding: "26px 36px", display: "flex", alignItems: "center", gap: 22 }}>
              <Icon kind={s.icon} size={72} />
              <div style={{ fontSize: 46, fontWeight: 650 }}>{s.label}</div>
            </Card>
          </div>
        );
      })}
    </>
  );
};

const MEMBERS = [
  { x: 760, y: 440 },
  { x: 1060, y: 440 },
  { x: 760, y: 740 },
  { x: 1060, y: 740 },
];

const ProblemGroup: React.FC = () => {
  const lines = useAppear(50, 30);
  const lockP = useAppear(90);
  return (
    <>
      <Headline
        title="A small group wants to find overlaps."
        sub="The pilot has four participants. They look for shared interests and opportunities, without anyone handing over raw data."
      />
      <svg width={1920} height={1080} style={{ position: "absolute", left: 0, top: 0 }}>
        {[
          [0, 1],
          [2, 3],
          [0, 2],
          [1, 3],
          [0, 3],
          [1, 2],
        ].map(([a, b], i) => (
          <line
            key={i}
            x1={MEMBERS[a].x + 100}
            y1={MEMBERS[a].y + 100}
            x2={MEMBERS[b].x + 100}
            y2={MEMBERS[b].y + 100}
            stroke={C.accent}
            strokeWidth={5}
            strokeDasharray="14 14"
            opacity={lines * 0.7}
          />
        ))}
      </svg>
      {MEMBERS.map((m, i) => {
        const p = useAppear(16 + i * 8);
        return (
          <div
            key={i}
            style={{
              position: "absolute",
              left: m.x,
              top: m.y,
              width: 200,
              height: 200,
              borderRadius: 100,
              background: C.card,
              border: `4px solid ${C.accent}`,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              opacity: p,
              transform: `scale(${0.7 + 0.3 * p})`,
            }}
          >
            <Icon kind="person" size={110} color={C.ink} />
            <div
              style={{
                position: "absolute",
                right: -6,
                bottom: -6,
                width: 76,
                height: 76,
                borderRadius: 38,
                background: C.accent,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                opacity: lockP,
                transform: `scale(${lockP})`,
              }}
            >
              <Icon kind="lock" size={48} color="#fff" />
            </div>
          </div>
        );
      })}
      <Rise delay={100} style={{ position: "absolute", left: 140, top: 640, width: 500 }}>
        <div style={{ fontSize: 44, fontWeight: 700, lineHeight: 1.25 }}>
          Shared interests?
          <br />
          Ways to help?
        </div>
      </Rise>
      <Rise delay={110} style={{ position: "absolute", left: 1380, top: 640, width: 460 }}>
        <div style={{ fontSize: 44, fontWeight: 700, lineHeight: 1.25, color: C.accent }}>
          Raw data stays private.
        </div>
      </Rise>
    </>
  );
};

// Step 1: Harvest
const SOURCE_ROWS = [
  { label: "AI coding sessions", on: true },
  { label: "Meeting notes", on: true },
  { label: "Browser history", on: true },
  { label: "Calendar", on: true },
  { label: "Sent email", on: false },
  { label: "Messages", on: false },
];

const Toggle: React.FC<{ on: boolean; delay: number }> = ({ on, delay }) => {
  const a = useAppear(delay, 14);
  const p = on ? a : 0;
  return (
    <div
      style={{
        width: 92,
        height: 50,
        borderRadius: 25,
        background: p > 0.5 ? C.accent : C.offSoft,
        border: `2px solid ${p > 0.5 ? C.accent : C.line}`,
        position: "relative",
      }}
    >
      <div
        style={{
          position: "absolute",
          top: 4,
          left: 4 + p * 42,
          width: 38,
          height: 38,
          borderRadius: 19,
          background: "#fff",
          boxShadow: "0 2px 4px rgba(0,0,0,0.15)",
        }}
      />
    </div>
  );
};

const HarvestStep: React.FC = () => (
  <StepLayout
    index={0}
    title="Harvest your own recent output."
    sub="On your own Mac. Only from sources you turn on."
  >
    <div style={{ display: "flex", gap: 70, alignItems: "flex-start" }}>
      <Rise delay={10}>
        <Card style={{ width: 860, padding: "28px 40px" }}>
          <div style={{ display: "flex", gap: 12, marginBottom: 14 }}>
            {[0, 1, 2].map((i) => (
              <div key={i} style={{ width: 18, height: 18, borderRadius: 9, background: C.line }} />
            ))}
          </div>
          {SOURCE_ROWS.map((row, i) => (
            <div
              key={row.label}
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                padding: "11px 0",
                borderTop: i ? `2px solid ${C.offSoft}` : "none",
              }}
            >
              <div style={{ fontSize: 38, fontWeight: 550, color: row.on ? C.ink : C.muted }}>
                {row.label}
              </div>
              <Toggle on={row.on} delay={24 + i * 7} />
            </div>
          ))}
        </Card>
      </Rise>
      <div style={{ display: "flex", flexDirection: "column", gap: 34, paddingTop: 30 }}>
        {["Last 14 days", "Your own words only", "Off by default for email and messages"].map(
          (t, i) => (
            <Rise key={t} delay={60 + i * 12}>
              <div style={{ display: "flex", alignItems: "center", gap: 20, maxWidth: 640 }}>
                <div style={{ flexShrink: 0, display: "flex" }}>
                  <Icon kind="check" size={58} />
                </div>
                <div style={{ fontSize: 42, fontWeight: 650, lineHeight: 1.2 }}>{t}</div>
              </div>
            </Rise>
          ),
        )}
      </div>
    </div>
  </StepLayout>
);

// Step 2: Extracts
const EXTRACTS = [
  { day: "Mon", text: "AI coding session: “help me plan the pilot page”", on: true },
  { day: "Tue", text: "Calendar: “community dinner planning call”", on: true },
  { day: "Wed", text: "Browser: read about local-first apps on 3 days", on: true },
  { day: "Thu", text: "Meeting notes: “ideas for a shared workshop space”", on: true },
  { day: "Fri", text: "A health topic, flagged as sensitive", on: false },
];

const ExtractsStep: React.FC = () => (
  <StepLayout
    index={1}
    title="Short extracts you review."
    sub="Keep or drop each one. Sensitive ones start out."
  >
    <Rise delay={8}>
      <Card style={{ padding: "18px 40px" }}>
        {EXTRACTS.map((x, i) => {
          const p = useAppear(16 + i * 9);
          return (
            <div
              key={x.day}
              style={{
                ...rise(p, 16),
                display: "flex",
                alignItems: "center",
                gap: 28,
                padding: "13px 0",
                borderTop: i ? `2px solid ${C.offSoft}` : "none",
              }}
            >
              <div style={{ fontSize: 36, fontWeight: 700, color: C.muted, width: 80 }}>{x.day}</div>
              <div
                style={{
                  flex: 1,
                  fontSize: 38,
                  color: x.on ? C.ink : C.muted,
                  fontStyle: x.on ? "normal" : "italic",
                }}
              >
                {x.text}
              </div>
              <Pill on={x.on} label={x.on ? "in" : "out"} />
            </div>
          );
        })}
      </Card>
    </Rise>
  </StepLayout>
);

// Step 3: Packet
const PacketStep: React.FC = () => (
  <StepLayout
    index={2}
    title="Hand a packet to your assistant."
    sub="Paste it into the assistant you already use. It does the thinking."
  >
    <div style={{ display: "flex", alignItems: "center", gap: 40 }}>
      <Rise delay={10}>
        <Card style={{ width: 700, padding: 36 }}>
          <div style={{ fontSize: 44, fontWeight: 750, marginBottom: 22 }}>Context packet</div>
          {["Your approved extracts", "A versioned prompt", "A fixed reply format"].map((t, i) => (
            <Rise key={t} delay={22 + i * 10}>
              <div
                style={{
                  fontSize: 38,
                  padding: "16px 24px",
                  borderRadius: 16,
                  background: i === 0 ? C.accentSoft : C.offSoft,
                  marginTop: i ? 14 : 0,
                  fontWeight: 550,
                }}
              >
                {t}
              </div>
            </Rise>
          ))}
        </Card>
      </Rise>
      <Arrow width={200} delay={60} />
      <Rise delay={70}>
        <Card style={{ width: 640, padding: 36 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 18, marginBottom: 24 }}>
            <Icon kind="chat" size={60} />
            <div style={{ fontSize: 42, fontWeight: 750 }}>Your assistant</div>
          </div>
          <div
            style={{
              fontSize: 36,
              background: C.accent,
              color: "#fff",
              padding: "16px 24px",
              borderRadius: 20,
              marginLeft: 80,
            }}
          >
            Here is my packet.
          </div>
          <Rise delay={95}>
            <div
              style={{
                fontSize: 36,
                background: C.offSoft,
                padding: "16px 24px",
                borderRadius: 20,
                marginTop: 16,
                marginRight: 80,
              }}
            >
              Here is your digest.
            </div>
          </Rise>
        </Card>
      </Rise>
    </div>
  </StepLayout>
);

// Step 4: Import
const DIGEST = ["Projects", "Interests", "Offers", "Needs", "Open questions", "Provocations"];

const ImportStep: React.FC = () => (
  <StepLayout
    index={3}
    title="Import the digest it writes."
    sub="ambient checks the format and links each item to your extracts."
  >
    <div style={{ display: "flex", alignItems: "center", gap: 40 }}>
      <Rise delay={10}>
        <Card style={{ width: 760, padding: 36, background: "#1E2532", border: "none" }}>
          <div
            style={{
              fontFamily: '"SF Mono", Menlo, monospace',
              fontSize: 34,
              color: "#E8E4DA",
              lineHeight: 1.7,
            }}
          >
            <div>$ ambient import</div>
            {["format checked", "linked to your extracts", "every item unshared"].map((t, i) => (
              <Rise key={t} delay={28 + i * 12}>
                <div>
                  <span style={{ color: "#5FD3BC" }}>{"✓"}</span> {t}
                </div>
              </Rise>
            ))}
          </div>
        </Card>
      </Rise>
      <Arrow width={150} delay={70} />
      <div style={{ display: "flex", flexWrap: "wrap", gap: 16, width: 700 }}>
        {DIGEST.map((d, i) => (
          <Rise key={d} delay={80 + i * 6}>
            <Pill on={i < 5} label={d} style={{ fontSize: 36, padding: "14px 28px" }} />
          </Rise>
        ))}
      </div>
    </div>
  </StepLayout>
);

// Step 5: Review
const REVIEW_ITEMS = [
  { kind: "Project", text: "A pilot page for a small group", final: "Approved" },
  { kind: "Interest", text: "Local-first software", final: "Approved" },
  { kind: "Offer", text: "Help plan a community dinner", final: "Approved" },
  { kind: "Need", text: "A cheaper workshop space", final: "Dropped" },
];

const ReviewStep: React.FC = () => {
  const frame = useCurrentFrame();
  return (
    <StepLayout
      index={4}
      title="Review each item."
      sub="Everything starts unshared. Approve, edit or drop."
    >
      <Rise delay={8}>
        <Card style={{ padding: "16px 40px" }}>
          {REVIEW_ITEMS.map((it, i) => {
            const flipAt = 50 + i * 16;
            const decided = frame >= flipAt;
            const dropped = decided && it.final === "Dropped";
            const label = decided ? it.final : "Unshared";
            return (
              <div
                key={it.text}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 28,
                  padding: "16px 0",
                  borderTop: i ? `2px solid ${C.offSoft}` : "none",
                }}
              >
                <div style={{ fontSize: 34, fontWeight: 700, color: C.muted, width: 190 }}>
                  {it.kind}
                </div>
                <div
                  style={{
                    flex: 1,
                    fontSize: 40,
                    color: dropped ? C.off : C.ink,
                    textDecoration: dropped ? "line-through" : "none",
                  }}
                >
                  {it.text}
                </div>
                <Pill on={decided && !dropped} label={label} style={{ minWidth: 200, textAlign: "center" }} />
              </div>
            );
          })}
        </Card>
      </Rise>
    </StepLayout>
  );
};

// Step 6: Share
const SHARED = ["A pilot page for a small group", "Local-first software", "Help plan a community dinner"];

const ShareStep: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (
    <StepLayout
      index={5}
      title="Share only what you approve."
      sub="Approved items go to a private pilot page. Each share is logged."
    >
      <div style={{ position: "relative", height: 520 }}>
        <Rise delay={6} style={{ position: "absolute", left: 0, top: 0 }}>
          <Card style={{ width: 640, height: 470, padding: 32, background: C.offSoft, borderStyle: "dashed" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
              <Icon kind="laptop" size={56} color={C.ink} />
              <div style={{ fontSize: 40, fontWeight: 750 }}>Your Mac</div>
            </div>
          </Card>
        </Rise>
        <Rise delay={14} style={{ position: "absolute", right: 0, top: 0 }}>
          <Card style={{ width: 760, height: 470, padding: 32, borderColor: C.accent }}>
            <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
              <Icon kind="lock" size={56} />
              <div style={{ fontSize: 40, fontWeight: 750 }}>Pilot page, private</div>
            </div>
          </Card>
        </Rise>
        {SHARED.map((t, i) => {
          const appear = useAppear(20 + i * 6);
          const move = spring({
            frame: frame - (60 + i * 10),
            fps,
            config: { damping: 200 },
            durationInFrames: 30,
          });
          const x = 32 + move * (1640 - 760 - 32 + 32);
          return (
            <div
              key={t}
              style={{
                position: "absolute",
                top: 120 + i * 108,
                left: x,
                opacity: appear,
                width: 680,
              }}
            >
              <div
                style={{
                  fontSize: 33,
                  fontWeight: 600,
                  padding: "18px 24px",
                  borderRadius: 16,
                  background: C.accentSoft,
                  color: C.ink,
                  display: "flex",
                  alignItems: "center",
                  gap: 14,
                  width: 590,
                  whiteSpace: "nowrap",
                  boxSizing: "border-box",
                }}
              >
                <span style={{ color: C.accent }}>{"✓"}</span>
                {t}
              </div>
            </div>
          );
        })}
      </div>
    </StepLayout>
  );
};

// Step 7: Synthesis
const OUTCOMES = [
  { head: "Overlaps", body: "Three of you are curious about local-first tools." },
  { head: "Unexpected connections", body: "A workshop space idea meets a dinner series." },
  { head: "Up to 3 opportunities", body: "Each with a small commitment, like 15 minutes of help." },
];

const SynthesisStep: React.FC = () => (
  <StepLayout
    index={6}
    title="Group synthesis finds overlaps."
    sub="It reads only the items people shared."
  >
    <div style={{ display: "flex", alignItems: "center", gap: 40 }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 130px)", gap: 24 }}>
        {[0, 1, 2, 3].map((i) => {
          const p = useAppear(8 + i * 6);
          return (
            <div
              key={i}
              style={{
                width: 130,
                height: 130,
                borderRadius: 65,
                border: `4px solid ${C.accent}`,
                background: C.card,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                opacity: p,
                transform: `scale(${0.7 + 0.3 * p})`,
              }}
            >
              <Icon kind="person" size={76} color={C.ink} />
            </div>
          );
        })}
      </div>
      <Arrow width={150} delay={36} />
      <div style={{ display: "flex", flexDirection: "column", gap: 20, flex: 1 }}>
        {OUTCOMES.map((o, i) => (
          <Rise key={o.head} delay={50 + i * 14}>
            <Card style={{ padding: "20px 32px" }}>
              <div style={{ fontSize: 38, fontWeight: 750, color: C.accent }}>{o.head}</div>
              <div style={{ fontSize: 34, marginTop: 6 }}>{o.body}</div>
            </Card>
          </Rise>
        ))}
      </div>
    </div>
  </StepLayout>
);

// Overview of the whole flow
const ZONES = [
  { label: "Your Mac", from: 0, to: 1 },
  { label: "Your assistant", from: 2, to: 3 },
  { label: "Your Mac", from: 4, to: 4 },
  { label: "Shared with the group", from: 5, to: 6 },
];

const Overview: React.FC = () => {
  const box = 196;
  const gap = 48;
  const left = (1920 - (box * 7 + gap * 6)) / 2;
  return (
    <>
      <Headline title="The whole flow" sub="Your data stays put. Only what you approve moves on." />
      {STEPS.map((s, i) => {
        const p = useAppear(10 + i * 8);
        return (
          <div
            key={s}
            style={{
              position: "absolute",
              top: 500,
              left: left + i * (box + gap),
              width: box,
              height: 170,
              ...rise(p, 20),
            }}
          >
            <Card
              style={{
                width: box,
                height: 170,
                boxSizing: "border-box",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                borderColor: C.accent,
              }}
            >
              <div style={{ fontSize: 34, fontWeight: 800, color: C.accent }}>{i + 1}</div>
              <div style={{ fontSize: 32, fontWeight: 700, marginTop: 6 }}>{s}</div>
            </Card>
          </div>
        );
      })}
      {STEPS.slice(0, -1).map((_, i) => (
        <Arrow
          key={i}
          width={gap}
          delay={18 + i * 8}
          style={{ position: "absolute", top: 565, left: left + i * (box + gap) + box }}
        />
      ))}
      {ZONES.map((z, i) => {
        const p = useAppear(80 + i * 10);
        const x0 = left + z.from * (box + gap);
        const x1 = left + z.to * (box + gap) + box;
        const shared = i === 3;
        return (
          <div
            key={i}
            style={{
              position: "absolute",
              top: 700,
              left: x0,
              width: x1 - x0,
              opacity: p,
            }}
          >
            <div
              style={{
                height: 10,
                borderRadius: 5,
                background: shared ? C.accent : i === 1 ? "#9FCFC4" : C.off,
              }}
            />
            <div
              style={{
                fontSize: 30,
                fontWeight: 650,
                marginTop: 14,
                textAlign: "center",
                color: shared ? C.accent : C.ink,
                lineHeight: 1.2,
              }}
            >
              {z.label}
            </div>
          </div>
        );
      })}
    </>
  );
};

const PROMISES = [
  { icon: "laptop", text: "Raw data stays on your Mac." },
  { icon: "eye", text: "Collectors are read-only." },
  { icon: "check", text: "Nothing is shared until you approve it." },
];

const PrivacyScene: React.FC = () => (
  <>
    <Headline title="The privacy promise" />
    <div
      style={{
        position: "absolute",
        top: 360,
        left: 140,
        right: 140,
        display: "flex",
        gap: 44,
      }}
    >
      {PROMISES.map((pr, i) => (
        <Rise key={pr.text} delay={16 + i * 18} style={{ flex: 1 }}>
          <Card style={{ padding: "52px 44px", height: 440, boxSizing: "border-box" }}>
            <div
              style={{
                width: 120,
                height: 120,
                borderRadius: 60,
                background: C.accentSoft,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Icon kind={pr.icon} size={80} />
            </div>
            <div style={{ fontSize: 54, fontWeight: 750, marginTop: 40, lineHeight: 1.15 }}>
              {pr.text}
            </div>
          </Card>
        </Rise>
      ))}
    </div>
    <Rise delay={90} style={{ position: "absolute", top: 870, left: 140, right: 140 }}>
      <div style={{ fontSize: 40, color: C.muted }}>
        No emails, phone numbers or links in extracts. Every share is logged.
      </div>
    </Rise>
  </>
);

const CloseScene: React.FC = () => {
  const p = useAppear(0, 26);
  const q = useAppear(14);
  const r = useAppear(26);
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", textAlign: "center" }}>
      <div style={{ ...rise(p, 20), display: "flex", alignItems: "baseline" }}>
        <div style={{ fontSize: 210, fontWeight: 800, letterSpacing: -7 }}>ambient</div>
        <div style={{ width: 40, height: 40, borderRadius: 20, background: C.accent, marginLeft: 12 }} />
      </div>
      <div style={{ ...rise(q), fontSize: 64, fontWeight: 700, color: C.accent, marginTop: 24 }}>
        natea.github.io/ambient
      </div>
      <div style={{ ...rise(r), fontSize: 40, color: C.muted, marginTop: 30 }}>
        Your words. Your Mac. Your call.
      </div>
    </AbsoluteFill>
  );
};

// ---------- Timeline ----------

const STEP_SCENES = [
  HarvestStep,
  ExtractsStep,
  PacketStep,
  ImportStep,
  ReviewStep,
  ShareStep,
  SynthesisStep,
];

export const Explainer: React.FC = () => {
  let at = 0;
  const seq = (dur: number, node: React.ReactNode, fadeIn = true) => {
    const from = at;
    at += dur;
    return (
      <Sequence key={from} from={from} durationInFrames={dur}>
        <Scene dur={dur} fadeIn={fadeIn}>
          {node}
        </Scene>
      </Sequence>
    );
  };
  return (
    <AbsoluteFill style={{ background: C.bg }}>
      {/* "Beauty Flow" by Kevin MacLeod (incompetech.com), CC BY 4.0. Trimmed to 70s with fades in public/. */}
      <Audio src={staticFile("beauty-flow.mp3")} volume={0.7} />
      {seq(T.title, <TitleScene />, false)}
      {seq(T.probA, <ProblemScattered />)}
      {seq(T.probB, <ProblemGroup />)}
      {STEP_SCENES.map((S) => seq(T.step, <S />))}
      {seq(T.overview, <Overview />)}
      {seq(T.privacy, <PrivacyScene />)}
      {seq(T.close, <CloseScene />)}
    </AbsoluteFill>
  );
};
