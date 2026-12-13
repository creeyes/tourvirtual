"use client";

import { Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { ARROWS, type Arrow, type NavLink, type Room } from "@/lib/types";
import { ARROW_META } from "./ArrowMarker";

interface LinkFormPanelProps {
  link: NavLink;
  otherRooms: Room[];
  onChange: (patch: Partial<Pick<NavLink, "toRoomId" | "arrow" | "label">>) => void;
  onDelete: () => void;
  onClose: () => void;
}

/** Panel de propiedades de la flecha seleccionada en el editor. */
export function LinkFormPanel({ link, otherRooms, onChange, onDelete, onClose }: LinkFormPanelProps) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-slate-900">Flecha de paso</h3>
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar propiedades"
          className="grid size-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
        >
          <X className="size-4" />
        </button>
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <div>
          <label htmlFor="link-target" className="block text-xs font-medium text-slate-600">
            Lleva a
          </label>
          <select
            id="link-target"
            value={link.toRoomId}
            onChange={(e) => onChange({ toRoomId: e.target.value })}
            className="mt-1 block min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-brand-500 focus:outline-none"
          >
            {otherRooms.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="link-label" className="block text-xs font-medium text-slate-600">
            Etiqueta (opcional)
          </label>
          <input
            id="link-label"
            type="text"
            value={link.label ?? ""}
            maxLength={60}
            placeholder="Ej.: Ir a la cocina"
            onChange={(e) => onChange({ label: e.target.value || null })}
            className="mt-1 block min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none"
          />
        </div>

        <div>
          <span className="block text-xs font-medium text-slate-600">Dirección</span>
          <div className="mt-1 flex gap-1">
            {ARROWS.map((dir: Arrow) => {
              const { label, Icon } = ARROW_META[dir];
              const active = link.arrow === dir;
              return (
                <button
                  key={dir}
                  type="button"
                  title={label}
                  aria-label={label}
                  aria-pressed={active}
                  onClick={() => onChange({ arrow: dir })}
                  className={`grid size-11 flex-1 place-items-center rounded-xl border transition-colors ${
                    active
                      ? "border-brand-600 bg-brand-50 text-brand-700"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  <Icon className="size-4.5" aria-hidden />
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
        <p className="text-xs text-slate-400">
          Posición: {link.x.toFixed(1)}%, {link.y.toFixed(1)}% · Arrastra la flecha sobre la foto para moverla
        </p>
        <Button variant="ghost" onClick={onDelete} className="text-red-600 hover:bg-red-50 hover:text-red-700">
          <Trash2 className="size-4" aria-hidden /> Borrar flecha
        </Button>
      </div>
    </div>
  );
}
