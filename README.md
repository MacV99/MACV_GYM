# MACV GYM

App web para llevar tu rutina del gym: grupos musculares, ejercicios con ilustración animada, series, repeticiones y peso. Interfaz en inglés o español.

## Cómo funciona

- **Astro** genera una página estática (sin servidor propio).
- Los datos viven en **Google Sheets**, a través de un Google Apps Script:
  - Lectura: JSONP (evita problemas de CORS).
  - Escritura: `POST` con una clave de escritura (se pide una vez y se guarda en el dispositivo).
- Una copia de los datos se guarda en `localStorage`, así la app abre al instante y luego se actualiza.
- Ilustraciones: [workout-guide](https://bryllim.github.io/workout-guide/) de Bryl Lim (CC BY-SA 4.0), en `public/exercises/<slug>/frame-{1,2,3}.webp`.

## Comandos

```bash
pnpm install    # instalar dependencias
pnpm dev        # servidor local en localhost:4321
pnpm build      # build estático a dist/
pnpm preview    # previsualizar el build
pnpm icons      # regenerar íconos de la app desde scripts/icon.svg
```

## Estructura

```
src/
├── layouts/Layout1.astro       ← <head>, fuentes, header + footer
├── pages/                      ← index y 404
├── sections/gym-tracker.astro  ← marcado y estilos del tracker
├── scripts/gym-tracker.js      ← lógica del tracker (datos, modal, arrastrar, idioma)
├── data/                       ← catálogo de ejercicios, textos EN/ES, mapeo a ilustraciones
└── styles/                     ← global.css (base) + project.css (colores y tokens)
```

Diseño: ver [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md).
