# Grain — browser woodworking studio

Open index.html in a modern WebGL browser, or publish the files on GitHub Pages. There is no build step or API key. All dependencies are bundled.

## GitHub Pages

1. Extract the ZIP. Create a GitHub repository, for example grain. A public repository works on GitHub Free.
2. Choose Add file → Upload files. Upload the extracted contents so index.html sits at the repository root. Commit to main.
3. In Settings → Pages → Build and deployment, select Deploy from a branch. Choose main and / (root), then Save.
4. After the deployment finishes, open Visit site in Pages settings. The usual address is https://YOUR-USERNAME.github.io/grain/ for a repository named grain.

GitHub documentation — https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site

## Start a build

- Open the project title menu for a blank project, rename, load, save, or restore the example. Changes autosave in one browser on one site. Save a .grain.json file before switching projects. Transfer it to your other device and use Open project file there. Only upload project files to a public repository if you want them shared.
- Pick dimensional stock, sheet goods or custom material. Check the store dimensions, especially plywood thickness. Enter finished sizes and quantity. Values accept decimals or fractions such as 1 1/2.
- Drag to orbit, scroll to zoom, right-drag to pan. On touch, use two fingers to zoom or pan. F fits all visible parts. Select a board in 3D or from Scene.
- V selects. G shows move handles. R shows rotation rings. Drag the colored controls, or type exact values in Properties. Y is up. X and Z locate the blank center. Position Y is the clearance between the lowest point of the part and the floor. Local X runs along the grain and local Z across it. Handle snapping uses the footer setting and 5-degree rotations. Hold Shift while rotating for 1-degree steps. Keyboard shortcuts work outside text fields.
- D duplicates. Delete removes. Ctrl or Command + Z undoes and Shift + Ctrl or Command + Z redoes.
- C opens the cut tools. Edit finished dimensions directly to trim symmetrically. Split a rectangular blank to keep both parts with saw kerf removed. Split before adding a centered edge notch. Positive miter angles shorten the local −Z edge. Negative angles shorten +Z.
- Cut list groups matching parts and estimates stock. Each board shows a numbered diagram, cut order, part offsets and offcuts. Follow the listed sequence for each piece. Thin boards are enlarged vertically in diagrams for legibility. Use the listed measurements. Print or export CSV.

## Scope

The planner packs rectangular blanks into stock of the exact specified size and material, preserving grain direction. It allows the selected kerf between pieces. It does not optimize across different stock lengths or guarantee minimum waste. Hidden parts count. Oversize parts appear with a warning and are excluded from purchase totals. Allow extra for defects, trimming, and mistakes. Fasteners, finishes and structural checks are outside the estimate. The example is a modeling demonstration. Parts move independently and can overlap.

## Source

Edit app.js for the catalog, geometry and cut planner, style.css for the layout, and index.html for the interface. Three.js r160 and its adapted OrbitControls and TransformControls are covered by LICENSE.txt. Lucide 0.468.0 is covered by ICONS.txt.

## Selection and joints in version 2

- In Select mode, Shift-click toggles individual parts. Shift-drag selects every displayed part the rectangle touches, including parts behind others. Ctrl+Shift-drag adds to the selection. G and R transform the group around the last selected part. D and Delete act on the whole group.
- Move handles snap to 1/8 inch by default and align nearby board extents along the direction of movement. Hold Shift to move freely. The magnet menu sets the interval or turns snapping off.
- Press C, choose Crosscut or Rip, and click the board to lock the blue guide. Use the slider, type a distance, or choose ¼, ½, or ¾. The fractions measure from the start of the blank. Equal halves subtracts blade width before dividing. The Cut snap menu starts at 1 inch. Hold Shift for free pointer placement. Split board keeps both pieces. Clear centered notches before splitting.
- For a miter, press C, select Cut angle, click the desired end, choose degrees from square, and use Flip to change direction. Apply angle commits the cut. Choose 0° to restore a square end. Escape cancels the preview.
- Click one board and Ctrl-click a second in Select mode to fit a joint. Command-click works on macOS. Shift-select two boards and click Fit joint for the same operation. Automatic miters require overlapping, coplanar, equal-thickness stock without notches. The miter preview lets you choose which arms remain. A matching angle within 3° prompts before rotating the second board. Square flush joints can trim the second board to a supported face of the first. Undo restores both boards together.
- Source modules include interactions.js for picking and transforms, cuts.js for the live guide, and joints.js for fitting.


## Version 3

- Click the tabs on either edge of the desktop workspace to slide the panels in or out. Cut board is in Properties above Dimensions. Press C to access it even when the panel is closed.
- Undo and redo preserve the camera. Press F to reframe the project.
- The planner compares multiple arrangements, prioritizing fewer stock pieces, then fewer cuts, then larger usable offcuts. It uses a bounded search for lumber and tries both rip-first and crosscut-first layouts for sheets. Minimum means that the stock count was proven for the chosen stock sizes, blade width, grain direction and rectangular blanks. Best found means that an even smaller purchase may be possible.
- The diagram numbers correspond to the rows on each board. Offset is the distance along and across the original board to each part's starting corner. Each cutting instruction refers to the remaining rectangle at that offset. Unused dimensions exclude saw kerf.


## Version 4

- Click + to immediately add one full-size piece. Click the material name or thumbnail to configure dimensions, species and quantity.
- In Move mode (G), drag the body of any board to place it on the surface under the pointer. Drag empty space to orbit or right-drag to pan. The axis and plane handles still constrain movement. Holding Shift bypasses grid and edge snapping without disabling the ground.
- Position Y is the bottom clearance in inches, so 0 puts a part on the floor. Older project files still use internal center coordinates and open without conversion. Any part below the floor is raised to ground level.
- A single part aligns its closest face with the destination plane. Group drags retain the assembly orientation. Surface placement checks the target under the pointer, the floor and nearby solids.
- Desktop camera dragging requests browser pointer lock. If the browser or embedded viewer blocks it, the cursor is hidden during the drag and screen edges may limit mouse movement. Release the button to finish.
- Click Dimensions, Position or Rotation to collapse or expand that section. Section state is kept while switching boards in the current session.


## Version 5

- Press S or select Scale length. Drag an orange end to resize a single board along its grain, keeping the opposite end anchored. Shift bypasses snapping. The original stock stays unchanged. If the board exceeds stock, change its stock length in Cut board → Notch & stock.
- Parallel boards stop at contact. For a miter, cross boards of equal thickness on the same plane at more than 3° from parallel. Their profiles must support a valid miter and be free of notches. Hold Alt during surface dragging to stack instead. Collision checks validate proposed positions, including hidden parts. Existing overlaps in imported projects are not automatically repaired.
- In Select mode click one board and Ctrl-click the other. Short / Short is the first choice when possible. Color shows retained pieces. Choose Short or Long independently, check the lengths and apply. Undo restores both boards.
- Cut list measurements display inches rounded to the nearest 1/16. Angle labels use up to two decimal places. Exact model dimensions drive stock calculations. For precise work use the detailed CSV rows with decimal length and width. Rounding each part separately can change the overall total.
