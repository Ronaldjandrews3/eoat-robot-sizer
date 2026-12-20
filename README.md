# EOAT → Robot Sizer

An interactive 3D CAD engineering workbench that analyzes **End-of-Arm Tooling (EOAT)** CAD files directly in your browser and compares industrial and collaborative robot candidates—checking **payload mass, Center of Gravity (CoG) load curve, static/dynamic J4/J5/J6 wrist moments, J4/J5/J6 wrist mass moments of inertia, reach, repeatability, IP rating, and ISO 9409-1 flange fit**.

## Key Capabilities

- **Native Industrial CAD Import (100% Client-Side / Private)**:
  - **STEP (`.step`, `.stp`), IGES (`.igs`, `.iges`), BREP (`.brep`)** tessellated locally in a Web Worker using OpenCASCADE WASM (`occt-import-js`) with multi-body assembly & color preservation.
  - **STL, OBJ, 3MF, GLB/GLTF** parsed natively via Three.js.
- **Exact Polyhedral Mass & 3×3 Inertia Engine**:
  - Reference-shifted closed-form tetrahedral integration (Tonon / Mirtich) eliminates floating-point cancellation even for automotive EOAT files exported in plant/vehicle coordinates.
  - Per-body engineering material assignment (14 industrial alloys, extrusions, composites, polymers & pneumatic assemblies), hollow/extrusion fill factor, and optional weighed-mass override.
  - Exact Steiner Parallel Axis Theorem transfer from EOAT + Workpiece + Dresspack to the Robot J6 Flange and each candidate robot's true `d6` J5 wrist pivot offset, evaluating worst-case 360° J6 clocking eigenvalues.
- **Interactive 3D CAD Viewport**:
  - Click any face on the 3D EOAT model (**Pick Flange Face**) or use cardinal face snaps to align the ISO 9409-1 Robot J6 mounting flange directly onto your tooling.
  - Visual J6 flange collar, Tool0 triad, Combined CoG lever-arm vector, Workpiece ghost, Solid / X-Ray / Wireframe modes.
- **56-Robot Cross-OEM Catalog**:
  - Covers flagship 6-axis industrial arms, 4-axis palletizers, and certified cobots from **FANUC, ABB, KUKA, Yaskawa Motoman, Universal Robots, and Kawasaki** (3 kg to 1,700 kg payload).
  - Surfaces the **Governing Constraint**, catches the classic **Wrist Inertia / Axial Moment Trap** (when mass fits a smaller robot but inertia or wrist moment forces a larger class), plots the interactive **Payload vs. CoG Load Envelope Curve**, and shows **"Why Smaller Fails"** diagnostics.
- **Engineering Sizing Reports**:
  - Export clean printable HTML/PDF engineering sizing reports, machine-readable JSON specs, or download sample `.STL` EOAT files for testing.

## Getting Started

```bash
npm install
npm run dev
```

Open `http://localhost:5173` in your browser, drag-and-drop any EOAT `.STEP` / `.IGES` / `.STL` / `.OBJ` / `.3MF` / `.GLB` file onto the 3D viewport, or test the 5 built-in industrial EOAT assemblies.

## Try the wrist-load study

Can a robot exceed its wrist limits without picking up another kilogram?

1. Start with the **Dual-Zone Vacuum Palletizer** and the default process settings. Choose **Study workpiece offset** below the robot specifications.
2. Keep **X** selected and click **Nearest overload**. The model shifts the 22 kg workpiece by +780 mm. The total mass stays at 48.79 kg and factored payload utilization stays at 70.1%. The combined center of gravity moves 351.7 mm along X. J6 inertia rises from 48.8% to 100.1% of the catalog limit.
3. Choose **Z**, then **Nearest overload** again. This time the first over-limit sample occurs at +595 mm and J4 inertia governs. Choose **Baseline** or close the dialog to return to your original view.

The chart compares the largest factored moment and inertia percentages across J4–J6 with the fixed payload percentage. Each point moves the workpiece center relative to its original flange coordinates. The tool, dresspack, robot and process stay fixed. The study samples ±1,000 mm in 5 mm steps and checks both directions. An overloaded baseline can also reveal a nearby sample within the modeled limits. Changes stay in the dialog and never enter exported reports.

These are hypothetical screening results. The study does not model grip, clearance, collisions, motion paths or changes to the tool itself. A sampled transition is approximate. Verify the application and load data with the robot manufacturer.

## Verification & Tests

```bash
npm test       # Runs physics, robot sizing, and OpenCASCADE STEP integration tests
npm run build  # TypeScript check + production Vite build
```

## Security Notes

- CAD files are parsed entirely in the browser and never uploaded. Files over 200 MB are refused.
- `.gltf` / `.glb` files must be self-contained: links to external buffers or textures are refused, so opening a model never makes the browser fetch an address chosen by whoever made the file.
- `vercel.json` sets a Content Security Policy and other security headers for Vercel deployments. If you host elsewhere, copy those headers into that host's configuration.
