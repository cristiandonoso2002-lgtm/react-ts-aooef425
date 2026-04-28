import React, { useState, useEffect, useCallback, useRef } from "react";
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts";

/* ─── CONSTANTS & UTILS ───────────────────────────────────────────── */
const STORE = "fittrack-cdp-v1";
const G = "#39FF14";
const B = "#00D4FF";
const todayStr = () => new Date().toISOString().split("T")[0];
const fmt = (s) => { try { return new Date(s + "T12:00").toLocaleDateString("es-CL", { day: "numeric", month: "short" }); } catch { return s; } };
const uid = () => Math.random().toString(36).slice(2, 8);
const epley = (w, r) => (!w || !r) ? 0 : +r === 1 ? +w : Math.round(+w * (1 + +r / 30));

const INIT = {
  profile: { name: "", calGoal: 2500, proGoal: 160, geminiKey: "" },
  nutrition: [],
  workouts: [],
  weights: [],
};

const persist = async (d) => { try { await window.storage.set(STORE, JSON.stringify(d)); } catch {} };
const retrieve = async () => { try { const r = await window.storage.get(STORE); return r ? JSON.parse(r.value) : null; } catch { return null; } };

/* ─── SVG RING ────────────────────────────────────────────────────── */
function Ring({ val = 0, max = 1, color = G, size = 90, sw = 9, children }) {
  const r = (size - sw) / 2;
  const c = 2 * Math.PI * r;
  const d = Math.min(val / max, 1) * c;
  return (
    <div style={{ position: "relative", width: size, height: size, flexShrink: 0 }}>
      <svg width={size} height={size} style={{ position: "absolute", transform: "rotate(-90deg)" }}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#1e1e1e" strokeWidth={sw} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={sw}
          strokeDasharray={`${d} ${c}`} strokeLinecap="round" style={{ transition: "stroke-dasharray .6s ease" }} />
      </svg>
      <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
        {children}
      </div>
    </div>
  );
}

/* ─── MODAL ───────────────────────────────────────────────────────── */
function Modal({ onClose, title, children }) {
  return (
    <div onClick={onClose} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.85)", zIndex: 200, display: "flex", alignItems: "flex-end", justifyContent: "center" }}>
      <div onClick={e => e.stopPropagation()} style={{ background: "#111", borderRadius: "20px 20px 0 0", padding: "20px 16px 30px", width: "100%", maxWidth: 430, maxHeight: "88vh", overflowY: "auto", border: "1px solid #222" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
          <span style={{ fontFamily: "'Bebas Neue'", fontSize: 22, letterSpacing: ".05em" }}>{title}</span>
          <button onClick={onClose} style={{ background: "#222", borderRadius: "50%", width: 30, height: 30, color: "#fff", fontSize: 18, cursor: "pointer", border: "none", display: "flex", alignItems: "center", justifyContent: "center" }}>×</button>
        </div>
        {children}
      </div>
    </div>
  );
}

/* ─── ADD FOOD MODAL ──────────────────────────────────────────────── */
function AddFoodModal({ geminiKey, onAdd, onClose }) {
  const [tab, setTab] = useState("manual");
  const [form, setForm] = useState({ name: "", cal: "", pro: "", carb: "", fat: "" });
  const [img, setImg] = useState(null);
  const [scanning, setScanning] = useState(false);
  const [aiResult, setAiResult] = useState(null);
  const fileRef = useRef();

  const handleFile = (e) => {
    const f = e.target.files[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = (ev) => { setImg(ev.target.result.split(",")[1]); setAiResult(null); };
    reader.readAsDataURL(f);
  };

  const analyze = async () => {
    if (!geminiKey) { alert("Primero agrega tu Gemini API Key en la sección Perfil ⚙️"); return; }
    setScanning(true);
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${geminiKey}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [
            { inlineData: { mimeType: "image/jpeg", data: img } },
            { text: 'Analiza esta imagen de comida y responde SOLO con JSON sin markdown ni backticks. Formato exacto: {"foods":[{"name":"nombre","cal":0,"pro":0,"carb":0,"fat":0}],"total":{"cal":0,"pro":0,"carb":0,"fat":0}}. Estima para la porción visible. Solo JSON, nada más.' }
          ]}]
        })
      });
      const json = await res.json();
      const raw = (json.candidates?.[0]?.content?.parts?.[0]?.text || "").replace(/```json|```/g, "").trim();
      const parsed = JSON.parse(raw);
      setAiResult(parsed);
      setForm({ name: parsed.foods.map(f => f.name).join(", "), cal: String(parsed.total.cal), pro: String(parsed.total.pro), carb: String(parsed.total.carb), fat: String(parsed.total.fat) });
    } catch { alert("No se pudo analizar. Verifica tu API key o ingresa manualmente."); }
    setScanning(false);
  };

  const submit = () => {
    if (!form.name || !form.cal) return;
    onAdd({ id: uid(), name: form.name, cal: +form.cal || 0, pro: +form.pro || 0, carb: +form.carb || 0, fat: +form.fat || 0, time: new Date().toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit" }) });
    onClose();
  };

  const Inp = ({ label, ...rest }) => (
    <div>
      {label && <p style={{ fontSize: 10, color: "#555", marginBottom: 4 }}>{label}</p>}
      <input {...rest} style={{ width: "100%", background: "#1a1a1a", border: "1px solid #2a2a2a", borderRadius: 10, padding: "10px 13px", color: "#fff", fontSize: 14, outline: "none", fontFamily: "'DM Sans'", ...rest.style }} />
    </div>
  );

  return (
    <Modal onClose={onClose} title="Agregar Comida">
      <div style={{ display: "flex", background: "#1a1a1a", borderRadius: 10, padding: 3, gap: 3, marginBottom: 14 }}>
        {[["manual", "✏️ Manual"], ["photo", "📸 Foto IA"]].map(([v, l]) => (
          <button key={v} onClick={() => setTab(v)} style={{ flex: 1, padding: "8px 0", borderRadius: 8, background: tab === v ? G : "transparent", color: tab === v ? "#000" : "#666", fontWeight: 700, fontSize: 13, border: "none", cursor: "pointer", fontFamily: "'DM Sans'", transition: "all .2s" }}>{l}</button>
        ))}
      </div>

      {tab === "photo" && (
        <div style={{ marginBottom: 12 }}>
          {!img ? (
            <button onClick={() => fileRef.current.click()} style={{ width: "100%", padding: "36px 0", background: "#161616", border: "2px dashed #2a2a2a", borderRadius: 12, color: "#444", fontSize: 14, cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", gap: 8, fontFamily: "'DM Sans'" }}>
              <span style={{ fontSize: 34 }}>📸</span>Seleccionar foto de comida
            </button>
          ) : (
            <div style={{ position: "relative" }}>
              <img src={`data:image/jpeg;base64,${img}`} style={{ width: "100%", borderRadius: 12, maxHeight: 180, objectFit: "cover" }} alt="comida" />
              <button onClick={() => { setImg(null); setAiResult(null); }} style={{ position: "absolute", top: 8, right: 8, background: "rgba(0,0,0,.75)", borderRadius: "50%", width: 28, height: 28, color: "#fff", border: "none", cursor: "pointer", fontSize: 16, display: "flex", alignItems: "center", justifyContent: "center" }}>×</button>
            </div>
          )}
          <input ref={fileRef} type="file" accept="image/*" capture="environment" onChange={handleFile} style={{ display: "none" }} />
          {img && !aiResult && (
            <button onClick={analyze} style={{ marginTop: 8, width: "100%", padding: 12, background: scanning ? "#1a1a1a" : G, color: scanning ? "#555" : "#000", border: "none", borderRadius: 12, fontWeight: 700, fontSize: 14, cursor: "pointer", fontFamily: "'DM Sans'" }}>
              {scanning ? "⏳ Analizando con IA..." : "🔍 Analizar calorías con IA"}
            </button>
          )}
          {aiResult && (
            <div style={{ marginTop: 8, padding: 12, background: "#0d2a1a", borderRadius: 10, border: `1px solid ${G}44` }}>
              <p style={{ fontSize: 11, color: G, marginBottom: 6, fontWeight: 700 }}>✅ IA detectó:</p>
              {aiResult.foods?.map((f, i) => <p key={i} style={{ fontSize: 12, color: "#aaa", marginBottom: 2 }}>• {f.name} — {f.cal} kcal</p>)}
              <p style={{ fontSize: 11, color: "#666", marginTop: 6 }}>Puedes editar los valores abajo antes de guardar</p>
            </div>
          )}
        </div>
      )}

      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <Inp label="Nombre" placeholder="Ej: Arroz con pollo, Ensalada..." value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))} />
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
          <Inp label="Calorías (kcal)" type="number" placeholder="0" value={form.cal} onChange={e => setForm(p => ({ ...p, cal: e.target.value }))} />
          <Inp label="Proteína (g)" type="number" placeholder="0" value={form.pro} onChange={e => setForm(p => ({ ...p, pro: e.target.value }))} />
          <Inp label="Carbohidratos (g)" type="number" placeholder="0" value={form.carb} onChange={e => setForm(p => ({ ...p, carb: e.target.value }))} />
          <Inp label="Grasas (g)" type="number" placeholder="0" value={form.fat} onChange={e => setForm(p => ({ ...p, fat: e.target.value }))} />
        </div>
        <button onClick={submit} style={{ marginTop: 4, padding: 13, background: form.name && form.cal ? G : "#1a2a1a", color: form.name && form.cal ? "#000" : "#444", border: "none", borderRadius: 12, fontWeight: 700, fontSize: 14, cursor: "pointer", fontFamily: "'DM Sans'", transition: "all .2s" }}>
          + Registrar comida
        </button>
      </div>
    </Modal>
  );
}

/* ─── NUTRITION TAB ───────────────────────────────────────────────── */
function NutritionTab({ data, update }) {
  const [showAdd, setShowAdd] = useState(false);
  const entry = data.nutrition.find(n => n.date === todayStr());
  const items = entry?.items || [];
  const T = items.reduce((a, f) => ({ cal: a.cal + f.cal, pro: a.pro + f.pro, carb: a.carb + f.carb, fat: a.fat + f.fat }), { cal: 0, pro: 0, carb: 0, fat: 0 });
  const { calGoal, proGoal } = data.profile;

  const addItem = (food) => update(p => {
    const idx = p.nutrition.findIndex(n => n.date === todayStr());
    if (idx >= 0) { const n = [...p.nutrition]; n[idx] = { ...n[idx], items: [...n[idx].items, food] }; return { ...p, nutrition: n }; }
    return { ...p, nutrition: [...p.nutrition, { id: uid(), date: todayStr(), items: [food] }] };
  });

  const removeItem = (id) => update(p => {
    const idx = p.nutrition.findIndex(n => n.date === todayStr());
    if (idx < 0) return p;
    const n = [...p.nutrition]; n[idx] = { ...n[idx], items: n[idx].items.filter(f => f.id !== id) };
    return { ...p, nutrition: n };
  });

  const chartData = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(); d.setDate(d.getDate() - (6 - i));
    const ds = d.toISOString().split("T")[0];
    const e = data.nutrition.find(n => n.date === ds);
    return { name: fmt(ds), cal: e?.items.reduce((s, f) => s + f.cal, 0) || 0 };
  });

  return (
    <div style={{ padding: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 20 }}>
        <div>
          <h1 style={{ fontFamily: "'Bebas Neue'", fontSize: 30, letterSpacing: ".05em", lineHeight: 1 }}>NUTRICIÓN</h1>
          <p style={{ fontSize: 12, color: "#555", marginTop: 3 }}>{new Date().toLocaleDateString("es-CL", { weekday: "long", day: "numeric", month: "long" })}</p>
        </div>
        <button onClick={() => setShowAdd(true)} style={{ background: G, color: "#000", borderRadius: "50%", width: 44, height: 44, fontSize: 24, display: "flex", alignItems: "center", justifyContent: "center", border: "none", cursor: "pointer", fontWeight: 900, boxShadow: `0 0 16px ${G}55` }}>+</button>
      </div>

      {/* Calorie ring card */}
      <div style={{ background: "#111", border: "1px solid #1e1e1e", borderRadius: 18, padding: 18, marginBottom: 12 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <Ring val={T.cal} max={calGoal} color={G} size={108} sw={10}>
            <span style={{ fontFamily: "'Bebas Neue'", fontSize: 26, color: G, lineHeight: 1 }}>{T.cal}</span>
            <span style={{ fontSize: 9, color: "#444" }}>de {calGoal}</span>
            <span style={{ fontSize: 9, color: "#333" }}>kcal</span>
          </Ring>
          <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 10 }}>
            {[
              { label: "Proteína", val: T.pro, max: proGoal, color: "#FF6B35" },
              { label: "Carbos", val: T.carb, max: Math.round(calGoal * 0.45 / 4), color: "#FFD93D" },
              { label: "Grasas", val: T.fat, max: Math.round(calGoal * 0.25 / 9), color: "#FF4D6D" },
            ].map(m => (
              <div key={m.label}>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 3 }}>
                  <span style={{ fontSize: 11, color: "#555" }}>{m.label}</span>
                  <span style={{ fontSize: 11, color: m.color, fontWeight: 700 }}>{m.val}g</span>
                </div>
                <div style={{ height: 5, background: "#1e1e1e", borderRadius: 3, overflow: "hidden" }}>
                  <div style={{ height: "100%", width: `${Math.min(m.val / m.max, 1) * 100}%`, background: m.color, borderRadius: 3, transition: "width .6s ease" }} />
                </div>
              </div>
            ))}
          </div>
        </div>
        <p style={{ textAlign: "center", fontSize: 11, color: T.cal >= calGoal ? "#FF4D6D" : "#444", marginTop: 12 }}>
          {T.cal >= calGoal ? "⚠️ Meta alcanzada" : <>Faltan <span style={{ color: G, fontWeight: 700 }}>{calGoal - T.cal} kcal</span> para tu meta</>}
        </p>
      </div>

      {/* Weekly chart */}
      <div style={{ background: "#111", border: "1px solid #1e1e1e", borderRadius: 18, padding: 16, marginBottom: 12 }}>
        <p style={{ fontFamily: "'Bebas Neue'", fontSize: 12, color: "#444", letterSpacing: ".08em", marginBottom: 10 }}>ESTA SEMANA</p>
        <ResponsiveContainer width="100%" height={90}>
          <BarChart data={chartData} barSize={20}>
            <XAxis dataKey="name" tick={{ fontSize: 9, fill: "#444" }} axisLine={false} tickLine={false} />
            <Tooltip contentStyle={{ background: "#1a1a1a", border: "1px solid #2a2a2a", borderRadius: 8, fontSize: 11 }} formatter={v => [`${v} kcal`, ""]} cursor={{ fill: "#ffffff06" }} />
            <Bar dataKey="cal" fill={G} radius={[3, 3, 0, 0]} opacity={0.9} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Food log */}
      <p style={{ fontFamily: "'Bebas Neue'", fontSize: 12, color: "#444", letterSpacing: ".08em", marginBottom: 8 }}>REGISTRO DE HOY</p>
      {items.length === 0 ? (
        <div style={{ textAlign: "center", padding: "30px 0", color: "#2a2a2a" }}>
          <p style={{ fontSize: 38, marginBottom: 8 }}>🍽️</p>
          <p style={{ fontSize: 13, color: "#333" }}>Sin registros aún</p>
          <p style={{ fontSize: 11, marginTop: 4 }}>Toca + para agregar tu primera comida</p>
        </div>
      ) : items.map(f => (
        <div key={f.id} style={{ background: "#111", border: "1px solid #1e1e1e", borderRadius: 12, padding: "12px 14px", marginBottom: 8, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div>
            <p style={{ fontSize: 14, fontWeight: 600, lineHeight: 1.2 }}>{f.name}</p>
            <p style={{ fontSize: 10, color: "#444", marginTop: 3 }}>
              {f.time} · <span style={{ color: "#FF6B35" }}>P:{f.pro}g</span> · <span style={{ color: "#FFD93D" }}>C:{f.carb}g</span> · <span style={{ color: "#FF4D6D" }}>G:{f.fat}g</span>
            </p>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span style={{ fontFamily: "'Bebas Neue'", fontSize: 24, color: G, lineHeight: 1 }}>{f.cal}</span>
            <button onClick={() => removeItem(f.id)} style={{ background: "#2a1010", border: "none", borderRadius: 8, width: 28, height: 28, color: "#ff4444", cursor: "pointer", fontSize: 15, display: "flex", alignItems: "center", justifyContent: "center" }}>×</button>
          </div>
        </div>
      ))}
      {showAdd && <AddFoodModal geminiKey={data.profile.geminiKey} onAdd={addItem} onClose={() => setShowAdd(false)} />}
    </div>
  );
}

/* ─── GYM TAB ─────────────────────────────────────────────────────── */
function GymTab({ data, update }) {
  const [wkt, setWkt] = useState(null);
  const [wktName, setWktName] = useState("Entrenamiento");
  const [addEx, setAddEx] = useState(false);
  const [exName, setExName] = useState("");

  const getLastEx = (name) => {
    const w = data.workouts.find(w => w.exercises.some(e => e.name.toLowerCase() === name.toLowerCase()));
    if (!w) return null;
    return { date: w.date, sets: w.exercises.find(e => e.name.toLowerCase() === name.toLowerCase()).sets };
  };

  const addExercise = () => {
    if (!exName.trim()) return;
    setWkt(p => ({ ...p, exercises: [...p.exercises, { name: exName.trim(), sets: [] }] }));
    setExName(""); setAddEx(false);
  };
  const addSet = (ei) => setWkt(p => { const ex = [...p.exercises]; ex[ei] = { ...ex[ei], sets: [...ex[ei].sets, { reps: "", weight: "" }] }; return { ...p, exercises: ex }; });
  const updSet = (ei, si, k, v) => setWkt(p => { const ex = [...p.exercises]; const sets = [...ex[ei].sets]; sets[si] = { ...sets[si], [k]: v }; ex[ei] = { ...ex[ei], sets }; return { ...p, exercises: ex }; });
  const delSet = (ei, si) => setWkt(p => { const ex = [...p.exercises]; ex[ei] = { ...ex[ei], sets: ex[ei].sets.filter((_, i) => i !== si) }; return { ...p, exercises: ex }; });
  const delEx = (ei) => setWkt(p => ({ ...p, exercises: p.exercises.filter((_, i) => i !== ei) }));

  const finish = () => {
    const w = {
      id: uid(), date: todayStr(), name: wkt.name,
      exercises: wkt.exercises.map(e => ({ name: e.name, sets: e.sets.filter(s => s.reps && s.weight).map(s => ({ reps: +s.reps, weight: +s.weight })) })).filter(e => e.sets.length > 0)
    };
    if (w.exercises.length > 0) update(p => ({ ...p, workouts: [w, ...p.workouts] }));
    setWkt(null);
  };

  /* ACTIVE WORKOUT */
  if (wkt) return (
    <div style={{ padding: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
        <div>
          <h1 style={{ fontFamily: "'Bebas Neue'", fontSize: 26, color: B, letterSpacing: ".05em", lineHeight: 1 }}>ENTRENANDO 💪</h1>
          <input value={wkt.name} onChange={e => setWkt(p => ({ ...p, name: e.target.value }))}
            style={{ background: "transparent", border: "none", color: "#555", fontSize: 12, outline: "none", marginTop: 2, fontFamily: "'DM Sans'", width: 200 }} />
        </div>
        <button onClick={finish} style={{ background: G, color: "#000", borderRadius: 10, padding: "9px 16px", fontWeight: 700, fontSize: 13, border: "none", cursor: "pointer", fontFamily: "'DM Sans'" }}>
          Finalizar ✓
        </button>
      </div>

      {wkt.exercises.map((ex, ei) => {
        const last = getLastEx(ex.name);
        const best = ex.sets.length ? Math.max(...ex.sets.filter(s => s.weight && s.reps).map(s => epley(+s.weight, +s.reps)), 0) : 0;
        return (
          <div key={ei} style={{ background: "#111", border: "1px solid #1e1e1e", borderRadius: 14, padding: 14, marginBottom: 10 }}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
              <p style={{ fontWeight: 700, fontSize: 15 }}>{ex.name}</p>
              <button onClick={() => delEx(ei)} style={{ background: "#2a1010", border: "none", borderRadius: 6, color: "#ff5555", cursor: "pointer", fontSize: 11, padding: "3px 8px", fontFamily: "'DM Sans'" }}>Quitar</button>
            </div>
            {last && <p style={{ fontSize: 10, color: "#444", marginBottom: 6 }}>📋 Anterior ({fmt(last.date)}): {last.sets.map(s => `${s.weight}×${s.reps}`).join(" · ")}</p>}
            {best > 0 && <p style={{ fontSize: 10, color: B, marginBottom: 8 }}>⚡ 1RM est. hoy: <strong>{best} kg</strong></p>}
            <div style={{ display: "grid", gridTemplateColumns: "28px 1fr 1fr 28px", gap: 6, marginBottom: 5 }}>
              {["#", "Peso kg", "Reps", ""].map(h => <span key={h} style={{ fontSize: 9, color: "#333" }}>{h}</span>)}
            </div>
            {ex.sets.map((s, si) => (
              <div key={si} style={{ display: "grid", gridTemplateColumns: "28px 1fr 1fr 28px", gap: 6, marginBottom: 6, alignItems: "center" }}>
                <span style={{ fontFamily: "'Bebas Neue'", fontSize: 16, color: G, textAlign: "center" }}>{si + 1}</span>
                <input type="number" value={s.weight} onChange={e => updSet(ei, si, "weight", e.target.value)} placeholder="kg"
                  style={{ background: "#1a1a1a", border: "1px solid #2a2a2a", borderRadius: 8, padding: 8, color: "#fff", fontSize: 15, textAlign: "center", outline: "none", fontFamily: "'DM Sans'", width: "100%" }} />
                <input type="number" value={s.reps} onChange={e => updSet(ei, si, "reps", e.target.value)} placeholder="reps"
                  style={{ background: "#1a1a1a", border: "1px solid #2a2a2a", borderRadius: 8, padding: 8, color: "#fff", fontSize: 15, textAlign: "center", outline: "none", fontFamily: "'DM Sans'", width: "100%" }} />
                <button onClick={() => delSet(ei, si)} style={{ background: "#2a1010", border: "none", borderRadius: 6, color: "#ff4444", cursor: "pointer", fontSize: 15, width: 28, height: 28, display: "flex", alignItems: "center", justifyContent: "center" }}>×</button>
              </div>
            ))}
            <button onClick={() => addSet(ei)} style={{ width: "100%", padding: "8px 0", background: "#161616", border: "1px dashed #2a2a2a", borderRadius: 8, color: "#444", fontSize: 12, cursor: "pointer", marginTop: 2, fontFamily: "'DM Sans'" }}>+ Serie</button>
          </div>
        );
      })}

      <button onClick={() => setAddEx(true)} style={{ width: "100%", padding: 14, background: "#0a1e2d", border: `1px dashed ${B}66`, borderRadius: 12, color: B, fontSize: 14, fontWeight: 600, cursor: "pointer", marginTop: 4, fontFamily: "'DM Sans'" }}>
        + Agregar ejercicio
      </button>
      {addEx && (
        <div style={{ background: "#111", border: "1px solid #1e1e1e", borderRadius: 14, padding: 14, marginTop: 10 }}>
          <input value={exName} onChange={e => setExName(e.target.value)} onKeyDown={e => e.key === "Enter" && addExercise()}
            placeholder="Ej: Press banca, Sentadilla, Pull-up..." autoFocus
            style={{ width: "100%", background: "#1a1a1a", border: "1px solid #2a2a2a", borderRadius: 10, padding: "10px 13px", color: "#fff", fontSize: 14, outline: "none", fontFamily: "'DM Sans'", marginBottom: 8 }} />
          <div style={{ display: "flex", gap: 8 }}>
            <button onClick={() => setAddEx(false)} style={{ flex: 1, padding: 10, background: "#1a1a1a", border: "1px solid #2a2a2a", borderRadius: 10, color: "#666", cursor: "pointer", fontFamily: "'DM Sans'" }}>Cancelar</button>
            <button onClick={addExercise} style={{ flex: 2, padding: 10, background: G, color: "#000", border: "none", borderRadius: 10, fontWeight: 700, cursor: "pointer", fontFamily: "'DM Sans'" }}>Agregar</button>
          </div>
        </div>
      )}
    </div>
  );

  /* HOME */
  const recent = data.workouts.slice(0, 5);
  return (
    <div style={{ padding: 16 }}>
      <h1 style={{ fontFamily: "'Bebas Neue'", fontSize: 30, letterSpacing: ".05em", color: B, marginBottom: 4, lineHeight: 1 }}>GYM</h1>
      <p style={{ fontSize: 12, color: "#555", marginBottom: 20 }}>Registra tus series, reps y pesos</p>

      <div style={{ background: "#111", border: "1px solid #1e1e1e", borderRadius: 18, padding: "22px 16px", marginBottom: 16, textAlign: "center" }}>
        <p style={{ fontSize: 38, marginBottom: 8 }}>⚡</p>
        <input value={wktName} onChange={e => setWktName(e.target.value)} placeholder="Nombre del entrenamiento"
          style={{ width: "100%", background: "#1a1a1a", border: "1px solid #2a2a2a", borderRadius: 10, padding: "10px 13px", color: "#fff", fontSize: 14, outline: "none", fontFamily: "'DM Sans'", textAlign: "center", marginBottom: 12 }} />
        <button onClick={() => setWkt({ name: wktName, exercises: [] })}
          style={{ width: "100%", padding: 14, background: B, color: "#000", border: "none", borderRadius: 12, fontWeight: 700, fontSize: 15, cursor: "pointer", fontFamily: "'DM Sans'", boxShadow: `0 0 20px ${B}44` }}>
          Iniciar entrenamiento →
        </button>
      </div>

      {recent.length > 0 && <>
        <p style={{ fontFamily: "'Bebas Neue'", fontSize: 12, color: "#444", letterSpacing: ".08em", marginBottom: 8 }}>HISTORIAL RECIENTE</p>
        {recent.map(w => {
          const vol = w.exercises.reduce((a, e) => a + e.sets.reduce((s, st) => s + st.weight * st.reps, 0), 0);
          return (
            <div key={w.id} style={{ background: "#111", border: "1px solid #1e1e1e", borderRadius: 12, padding: "12px 14px", marginBottom: 8, display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
              <div style={{ flex: 1 }}>
                <p style={{ fontSize: 14, fontWeight: 600 }}>{w.name}</p>
                <p style={{ fontSize: 10, color: "#444", marginTop: 2 }}>{fmt(w.date)} · {w.exercises.length} ejercicios</p>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginTop: 6 }}>
                  {w.exercises.slice(0, 3).map((e, i) => <span key={i} style={{ fontSize: 10, background: "#1a1a1a", color: "#666", padding: "2px 8px", borderRadius: 6, border: "1px solid #222" }}>{e.name}</span>)}
                  {w.exercises.length > 3 && <span style={{ fontSize: 10, color: "#333" }}>+{w.exercises.length - 3}</span>}
                </div>
              </div>
              <div style={{ textAlign: "right", marginLeft: 12 }}>
                <span style={{ fontFamily: "'Bebas Neue'", fontSize: 20, color: B }}>{vol > 0 ? vol.toLocaleString("es-CL") : "—"}</span>
                <p style={{ fontSize: 9, color: "#333" }}>kg vol.</p>
              </div>
            </div>
          );
        })}
      </>}
    </div>
  );
}

/* ─── PROGRESS TAB ────────────────────────────────────────────────── */
function ProgressTab({ data, update }) {
  const [view, setView] = useState("weight");
  const [selEx, setSelEx] = useState("");
  const [kg, setKg] = useState("");
  const [addW, setAddW] = useState(false);

  const allEx = [...new Set(data.workouts.flatMap(w => w.exercises.map(e => e.name)))];
  const weightChart = data.weights.slice(-20).map(w => ({ name: fmt(w.date), kg: w.kg }));

  const rmChart = selEx ? data.workouts.filter(w => w.exercises.some(e => e.name === selEx)).slice(-15).map(w => {
    const e = w.exercises.find(e => e.name === selEx);
    const best = e.sets.reduce((m, s) => Math.max(m, epley(s.weight, s.reps)), 0);
    return { name: fmt(w.date), "1RM": best };
  }) : [];

  const volChart = (() => {
    const wks = {};
    data.workouts.forEach(w => {
      const d = new Date(w.date + "T12:00"); const ws = new Date(d); ws.setDate(d.getDate() - d.getDay());
      const k = ws.toISOString().split("T")[0];
      wks[k] = (wks[k] || 0) + w.exercises.reduce((a, e) => a + e.sets.reduce((s, st) => s + st.weight * st.reps, 0), 0);
    });
    return Object.entries(wks).slice(-8).map(([d, vol]) => ({ name: fmt(d), vol }));
  })();

  const PRs = allEx.map(name => {
    const best = data.workouts.reduce((best, w) => {
      const e = w.exercises.find(e => e.name === name); if (!e) return best;
      const rm = e.sets.reduce((m, s) => Math.max(m, epley(s.weight, s.reps)), 0);
      return rm > best.rm ? { rm, date: w.date } : best;
    }, { rm: 0, date: "" });
    return { name, ...best };
  }).filter(p => p.rm > 0).sort((a, b) => b.rm - a.rm);

  const saveWeight = () => {
    if (!kg) return;
    update(p => ({ ...p, weights: [...p.weights.filter(w => w.date !== todayStr()), { date: todayStr(), kg: +kg }].sort((a, b) => a.date.localeCompare(b.date)) }));
    setKg(""); setAddW(false);
  };

  const Card = ({ title, children }) => (
    <div style={{ background: "#111", border: "1px solid #1e1e1e", borderRadius: 18, padding: 16, marginBottom: 12 }}>
      {title && <p style={{ fontFamily: "'Bebas Neue'", fontSize: 12, color: "#444", letterSpacing: ".08em", marginBottom: 12 }}>{title}</p>}
      {children}
    </div>
  );

  return (
    <div style={{ padding: 16 }}>
      <h1 style={{ fontFamily: "'Bebas Neue'", fontSize: 30, letterSpacing: ".05em", marginBottom: 16, lineHeight: 1 }}>PROGRESO 📈</h1>

      <div style={{ display: "flex", background: "#111", borderRadius: 12, padding: 3, gap: 3, marginBottom: 16, border: "1px solid #1e1e1e" }}>
        {[["weight", "⚖️ Peso"], ["strength", "💪 Fuerza"], ["volume", "📊 Volumen"]].map(([v, l]) => (
          <button key={v} onClick={() => setView(v)} style={{ flex: 1, padding: "9px 0", borderRadius: 9, background: view === v ? "#fff" : "transparent", color: view === v ? "#000" : "#444", fontWeight: 700, fontSize: 11, border: "none", cursor: "pointer", fontFamily: "'DM Sans'", transition: "all .2s" }}>{l}</button>
        ))}
      </div>

      {view === "weight" && (
        <Card title="PESO CORPORAL">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
            <span />
            <button onClick={() => setAddW(p => !p)} style={{ background: G, color: "#000", borderRadius: 8, padding: "5px 14px", fontWeight: 700, fontSize: 12, border: "none", cursor: "pointer", fontFamily: "'DM Sans'" }}>+ Registrar</button>
          </div>
          {addW && (
            <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
              <input type="number" value={kg} onChange={e => setKg(e.target.value)} placeholder="Tu peso hoy (kg)" autoFocus
                style={{ flex: 1, background: "#1a1a1a", border: "1px solid #2a2a2a", borderRadius: 10, padding: "10px 13px", color: "#fff", fontSize: 14, outline: "none", fontFamily: "'DM Sans'" }} />
              <button onClick={saveWeight} style={{ padding: "0 18px", background: G, color: "#000", border: "none", borderRadius: 10, fontWeight: 700, cursor: "pointer", fontFamily: "'DM Sans'" }}>OK</button>
            </div>
          )}
          {weightChart.length > 0 ? (
            <ResponsiveContainer width="100%" height={150}>
              <LineChart data={weightChart}>
                <XAxis dataKey="name" tick={{ fontSize: 9, fill: "#444" }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 9, fill: "#444" }} axisLine={false} tickLine={false} domain={["auto", "auto"]} />
                <Tooltip contentStyle={{ background: "#1a1a1a", border: "1px solid #2a2a2a", borderRadius: 8, fontSize: 11 }} formatter={v => [`${v} kg`, ""]} />
                <Line type="monotone" dataKey="kg" stroke={G} strokeWidth={2.5} dot={{ fill: G, r: 3, strokeWidth: 0 }} activeDot={{ r: 5, fill: G }} />
              </LineChart>
            </ResponsiveContainer>
          ) : <p style={{ color: "#2a2a2a", fontSize: 12, textAlign: "center", padding: "24px 0" }}>Registra tu peso para ver la curva de progreso</p>}
          {data.weights.length > 1 && (() => {
            const last = data.weights[data.weights.length - 1]; const first = data.weights[0];
            const diff = +(last.kg - first.kg).toFixed(1);
            return <p style={{ textAlign: "center", fontSize: 12, color: "#444", marginTop: 8 }}>Cambio total: <span style={{ color: diff < 0 ? G : "#FF4D6D", fontWeight: 700 }}>{diff > 0 ? "+" : ""}{diff} kg</span></p>;
          })()}
        </Card>
      )}

      {view === "strength" && (
        <>
          <select value={selEx} onChange={e => setSelEx(e.target.value)}
            style={{ width: "100%", background: "#1a1a1a", border: "1px solid #2a2a2a", borderRadius: 10, padding: "10px 13px", color: selEx ? "#fff" : "#555", fontSize: 14, outline: "none", fontFamily: "'DM Sans'", marginBottom: 12 }}>
            <option value="">— Selecciona un ejercicio —</option>
            {allEx.map(e => <option key={e} value={e}>{e}</option>)}
          </select>
          <Card title="1RM ESTIMADO (FÓRMULA EPLEY)">
            {rmChart.length > 0 ? (
              <ResponsiveContainer width="100%" height={150}>
                <LineChart data={rmChart}>
                  <XAxis dataKey="name" tick={{ fontSize: 9, fill: "#444" }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 9, fill: "#444" }} axisLine={false} tickLine={false} domain={["auto", "auto"]} />
                  <Tooltip contentStyle={{ background: "#1a1a1a", border: "1px solid #2a2a2a", borderRadius: 8, fontSize: 11 }} formatter={v => [`${v} kg`, ""]} />
                  <Line type="monotone" dataKey="1RM" stroke={B} strokeWidth={2.5} dot={{ fill: B, r: 3, strokeWidth: 0 }} activeDot={{ r: 5, fill: B }} />
                </LineChart>
              </ResponsiveContainer>
            ) : <p style={{ color: "#2a2a2a", fontSize: 12, textAlign: "center", padding: "24px 0" }}>{selEx ? "Sin datos para este ejercicio aún" : "Selecciona un ejercicio para ver su progresión"}</p>}
          </Card>
          {PRs.length > 0 && (
            <>
              <p style={{ fontFamily: "'Bebas Neue'", fontSize: 12, color: "#444", letterSpacing: ".08em", marginBottom: 8 }}>RÉCORDS PERSONALES 🏆</p>
              {PRs.slice(0, 6).map((p, i) => (
                <div key={p.name} style={{ background: "#111", border: i === 0 ? `1px solid ${B}44` : "1px solid #1e1e1e", borderRadius: 12, padding: "12px 14px", marginBottom: 8, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <div>
                    <p style={{ fontSize: 13, fontWeight: 600 }}>{p.name}</p>
                    <p style={{ fontSize: 10, color: "#444", marginTop: 2 }}>{fmt(p.date)}</p>
                  </div>
                  <div style={{ display: "flex", alignItems: "baseline", gap: 3 }}>
                    <span style={{ fontFamily: "'Bebas Neue'", fontSize: 26, color: i === 0 ? "#FFD93D" : "#888" }}>{p.rm}</span>
                    <span style={{ fontSize: 10, color: "#444" }}>kg</span>
                    {i === 0 && <span style={{ fontSize: 14, marginLeft: 2 }}>🥇</span>}
                  </div>
                </div>
              ))}
            </>
          )}
        </>
      )}

      {view === "volume" && (
        <Card title="VOLUMEN SEMANAL (series × reps × peso)">
          {volChart.length > 0 ? (
            <ResponsiveContainer width="100%" height={160}>
              <BarChart data={volChart} barSize={24}>
                <XAxis dataKey="name" tick={{ fontSize: 9, fill: "#444" }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 9, fill: "#444" }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ background: "#1a1a1a", border: "1px solid #2a2a2a", borderRadius: 8, fontSize: 11 }} formatter={v => [`${v.toLocaleString("es-CL")} kg`, "Volumen"]} cursor={{ fill: "#ffffff05" }} />
                <Bar dataKey="vol" fill={B} radius={[4, 4, 0, 0]} opacity={0.9} />
              </BarChart>
            </ResponsiveContainer>
          ) : <p style={{ color: "#2a2a2a", fontSize: 12, textAlign: "center", padding: "24px 0" }}>Registra entrenamientos para ver el volumen semanal</p>}
          <p style={{ fontSize: 10, color: "#2a2a2a", marginTop: 8, textAlign: "center" }}>Mayor volumen semanal = más sobrecarga progresiva</p>
        </Card>
      )}
    </div>
  );
}

/* ─── PROFILE TAB ─────────────────────────────────────────────────── */
function ProfileTab({ data, update }) {
  const [form, setForm] = useState({ ...data.profile });
  const [saved, setSaved] = useState(false);

  const save = () => {
    update(p => ({ ...p, profile: { ...form, calGoal: +form.calGoal || 2500, proGoal: +form.proGoal || 160 } }));
    setSaved(true); setTimeout(() => setSaved(false), 2000);
  };

  const clearData = () => {
    if (confirm("¿Borrar TODOS los registros? Esta acción no se puede deshacer."))
      update({ ...INIT, profile: data.profile });
  };

  const F = ({ label, ...rest }) => (
    <div>
      <p style={{ fontSize: 10, color: "#444", marginBottom: 4 }}>{label}</p>
      <input {...rest} style={{ width: "100%", background: "#1a1a1a", border: "1px solid #2a2a2a", borderRadius: 10, padding: "10px 13px", color: "#fff", fontSize: 14, outline: "none", fontFamily: "'DM Sans'", ...rest.style }} />
    </div>
  );

  const totalWorkouts = data.workouts.length;
  const totalNutrition = data.nutrition.reduce((s, n) => s + n.items.length, 0);

  return (
    <div style={{ padding: 16 }}>
      <h1 style={{ fontFamily: "'Bebas Neue'", fontSize: 30, letterSpacing: ".05em", marginBottom: 20, lineHeight: 1 }}>PERFIL ⚙️</h1>

      {/* Stats summary */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8, marginBottom: 16 }}>
        {[["Entrenos", totalWorkouts, B], ["Alimentos", totalNutrition, G], ["Pesajes", data.weights.length, "#FFD93D"]].map(([l, v, c]) => (
          <div key={l} style={{ background: "#111", border: "1px solid #1e1e1e", borderRadius: 12, padding: "12px 8px", textAlign: "center" }}>
            <p style={{ fontFamily: "'Bebas Neue'", fontSize: 28, color: c, lineHeight: 1 }}>{v}</p>
            <p style={{ fontSize: 10, color: "#444", marginTop: 2 }}>{l}</p>
          </div>
        ))}
      </div>

      <div style={{ background: "#111", border: "1px solid #1e1e1e", borderRadius: 16, padding: 16, marginBottom: 12 }}>
        <p style={{ fontFamily: "'Bebas Neue'", fontSize: 12, color: "#444", letterSpacing: ".08em", marginBottom: 12 }}>DATOS PERSONALES</p>
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <F label="Nombre" value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))} placeholder="Tu nombre" />
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            <F label="Meta calorías/día" type="number" value={form.calGoal} onChange={e => setForm(p => ({ ...p, calGoal: e.target.value }))} />
            <F label="Meta proteína g/día" type="number" value={form.proGoal} onChange={e => setForm(p => ({ ...p, proGoal: e.target.value }))} />
          </div>
        </div>
      </div>

      <div style={{ background: "#111", border: "1px solid #1e1e1e", borderRadius: 16, padding: 16, marginBottom: 12 }}>
        <p style={{ fontFamily: "'Bebas Neue'", fontSize: 12, color: "#444", letterSpacing: ".08em", marginBottom: 4 }}>📸 GEMINI API KEY</p>
        <p style={{ fontSize: 11, color: "#333", marginBottom: 10, lineHeight: 1.5 }}>Para el análisis de fotos de comida con IA. Gratis: hasta 1,500 imágenes/día.</p>
        <F label="" type="password" value={form.geminiKey} onChange={e => setForm(p => ({ ...p, geminiKey: e.target.value }))} placeholder="AIzaSy..." style={{ fontFamily: "monospace" }} />
        <a href="https://aistudio.google.com/app/apikey" target="_blank" rel="noreferrer"
          style={{ display: "block", marginTop: 8, fontSize: 11, color: G, textDecoration: "none" }}>
          → Obtener API key gratis en Google AI Studio ↗
        </a>
      </div>

      <button onClick={save} style={{ width: "100%", padding: 13, background: saved ? "#0d2a1a" : G, color: saved ? G : "#000", border: saved ? `1px solid ${G}` : "none", borderRadius: 12, fontWeight: 700, fontSize: 14, cursor: "pointer", fontFamily: "'DM Sans'", marginBottom: 8, transition: "all .3s" }}>
        {saved ? "✓ Guardado correctamente" : "Guardar cambios"}
      </button>

      <div style={{ background: "#111", border: "1px solid #2a1a1a", borderRadius: 16, padding: 16, marginTop: 8 }}>
        <p style={{ fontFamily: "'Bebas Neue'", fontSize: 12, color: "#ff4444", letterSpacing: ".08em", marginBottom: 10 }}>⚠️ ZONA DE PELIGRO</p>
        <button onClick={clearData} style={{ width: "100%", padding: 11, background: "#1a0a0a", border: "1px solid #3a1a1a", borderRadius: 10, color: "#ff5555", fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: "'DM Sans'" }}>
          🗑️ Borrar todos los registros
        </button>
      </div>

      <div style={{ textAlign: "center", marginTop: 24, paddingBottom: 8 }}>
        <p style={{ fontFamily: "'Bebas Neue'", fontSize: 12, color: "#1e1e1e", letterSpacing: ".15em" }}>CDP ANALYTICS & BUSINESS SOLUTIONS</p>
        <p style={{ fontSize: 10, color: "#1a1a1a", marginTop: 2 }}>FitTracker v1.0</p>
      </div>
    </div>
  );
}

/* ─── BOTTOM NAV ──────────────────────────────────────────────────── */
function BottomNav({ tab, setTab }) {
  return (
    <div style={{ position: "fixed", bottom: 0, left: "50%", transform: "translateX(-50%)", width: "100%", maxWidth: 430, background: "#0a0a0a", borderTop: "1px solid #161616", display: "flex", padding: "8px 0 12px", zIndex: 100 }}>
      {[["nutrition", "🥗", "Nutrición"], ["gym", "💪", "Gym"], ["progress", "📈", "Progreso"], ["profile", "⚙️", "Perfil"]].map(([id, icon, label]) => (
        <button key={id} onClick={() => setTab(id)} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 2, background: "transparent", padding: "4px 0", border: "none", cursor: "pointer" }}>
          <span style={{ fontSize: 20, filter: tab === id ? "none" : "grayscale(1) opacity(.3)", transition: "filter .2s" }}>{icon}</span>
          <span style={{ fontSize: 9, color: tab === id ? G : "#333", fontWeight: tab === id ? 700 : 400, fontFamily: "'DM Sans'", transition: "color .2s" }}>{label}</span>
          {tab === id && <div style={{ width: 4, height: 4, borderRadius: "50%", background: G, marginTop: 1 }} />}
        </button>
      ))}
    </div>
  );
}

/* ─── APP ROOT ────────────────────────────────────────────────────── */
export default function App() {
  const [data, setData] = useState(INIT);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState("nutrition");

  useEffect(() => { retrieve().then(d => { if (d) setData(d); setLoading(false); }); }, []);
  useEffect(() => { if (!loading) persist(data); }, [data, loading]);
  const update = useCallback((u) => setData(p => typeof u === "function" ? u(p) : u), []);

  if (loading) return (
    <div style={{ background: "#0a0a0a", height: "100vh", display: "flex", alignItems: "center", justifyContent: "center" }}>
      <style>{"@import url('https://fonts.googleapis.com/css2?family=Bebas+Neue&display=swap');"}</style>
      <span style={{ fontFamily: "'Bebas Neue', sans-serif", fontSize: 22, color: G, letterSpacing: ".15em" }}>CARGANDO...</span>
    </div>
  );

  return (
    <div style={{ background: "#0a0a0a", minHeight: "100vh", color: "#fff", fontFamily: "'DM Sans', sans-serif", maxWidth: 430, margin: "0 auto", position: "relative", paddingBottom: 80 }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Bebas+Neue&family=DM+Sans:wght@400;500;600;700&display=swap');
        * { box-sizing: border-box; }
        ::-webkit-scrollbar { display: none; }
        body { background: #0a0a0a; margin: 0; }
        select option { background: #1a1a1a; }
      `}</style>
      {tab === "nutrition" && <NutritionTab data={data} update={update} />}
      {tab === "gym" && <GymTab data={data} update={update} />}
      {tab === "progress" && <ProgressTab data={data} update={update} />}
      {tab === "profile" && <ProfileTab data={data} update={update} />}
      <BottomNav tab={tab} setTab={setTab} />
    </div>
  );
}
