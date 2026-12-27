"use client";
import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

/**
 * The screens the level window can play on. `w` x `h` is the CSS viewport the engine lays itself out for, so
 * the card in a phone frame is the same card a phone would draw. `pad` is the bezel, `stand` the monitor's neck
 * and foot. The CSS reads all four as custom properties (globals.css, `.device`), so there is one table.
 */
export const DEVICES = {
  phone: { label: "Phone", w: 390, h: 844, pad: 14, stand: 0 },
  desktop: { label: "Desktop", w: 960, h: 600, pad: 14, stand: 30 },
} as const;
export type Device = keyof typeof DEVICES;

/**
 * A bezel around the card that scales the engine's viewport to fit the slot it sits in. Only the iframe's CSS box
 * and transform change, so the engine reflows through its own ResizeObserver and the card keeps playing.
 *
 * `full` drops the bezel and gives the engine the whole slot at its real size. `corner` is a control that sits in the slot.
 */
export function DeviceFrame({ device, full, corner, children }: { device: Device; full: boolean; corner: ReactNode; children: ReactNode }) {
  const slot = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState<{ w: number; h: number } | null>(null); // the slot's size, unknown on the server

  useLayoutEffect(() => {
    const el = slot.current;
    if (!el) return;
    const measure = () => setRoom({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const { w, h, pad, stand } = full && room ? { ...room, pad: 0, stand: 0 } : DEVICES[device];
  const fitted = room ? Math.min(1, (room.w - 2 * pad) / w, (room.h - 2 * pad - stand) / h) : 0.5;
  const scale = Math.max(0.05, Math.floor(fitted * 1000) / 1000);
  const vars = { "--vw": `${w}px`, "--vh": `${h}px`, "--pad": `${pad}px`, "--stand": `${stand}px`, "--s": scale } as CSSProperties;
  return (
    <div className="device-slot" ref={slot}>
      <div className="device" data-device={device} style={vars}>
        {children}
      </div>
      {corner}
    </div>
  );
}

/** Phone or Desktop. Same pattern as the builder's Party / Lock screen pair: two buttons, `aria-pressed` on the active one. */
export function DeviceSwitch({ device, onChange }: { device: Device; onChange: (device: Device) => void }) {
  return (
    <div className="device-switch" role="group" aria-label="Preview on">
      {(Object.keys(DEVICES) as Device[]).map((id) => (
        <button key={id} type="button" className="btn" aria-pressed={device === id} onClick={() => onChange(id)}>
          {DEVICES[id].label}
        </button>
      ))}
    </div>
  );
}
