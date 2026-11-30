// Bullet choices and the context that carries the choice to the templates.
// Kept apart from bullets.jsx so that file exports only components (fast refresh).
import { createContext, useContext } from "react";

export const BULLET_STYLES = [
  { id: "auto", label: "Template" },
  { id: "disc", label: "Dot" },
  { id: "ring", label: "Ring" },
  { id: "square", label: "Square" },
  { id: "diamond", label: "Diamond" },
  { id: "dash", label: "Dash" },
  { id: "triangle", label: "Triangle" },
  { id: "chevron", label: "Chevron" },
  { id: "arrow", label: "Arrow" },
  { id: "check", label: "Tick" },
  { id: "star", label: "Star" },
];

export const BulletCtx = createContext({ style: "auto", accent: null });

export const useBulletStyle = () => useContext(BulletCtx);
