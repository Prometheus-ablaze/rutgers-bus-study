# Ops view review checklist

Go through this for every shot set (loop step 5 in [ops_view_workflow.md](ops_view_workflow.md)). When a rejection has a reason that isn't listed here, add it as a new line, with the date.

**Matches the reference**
- [ ] The background is pure black, and nothing has a filled surface except the building occluders.
- [ ] Lines have a pale core and a red halo, and near lines are brighter than far ones.
- [ ] The interior (seats, wheels, windows) can be seen through the body without turning into a tangle.

**Says something true**
- [ ] The number of rider dots equals the load; seated riders = min(load, 40).
- [ ] Only full, left-behind or bunched states are white-hot.
- [ ] Every number in 3D is also in the screen text (HUD).

**Readable and calm**
- [ ] Text contrast is at least 4.5:1 (palette tokens only; no new colours).
- [ ] The bloom never covers a label.
- [ ] At overview distance, buses read as buses, not noise.

**Craft**
- [ ] No all-caps labels, no monospace font, no middle-dot separators.
- [ ] Keyboard actions don't animate; mouse camera moves use the ease-in-out curve.
- [ ] Reduced motion is respected.

**Performance**
- [ ] The `?stats=1` overlay shows 60 fps; draw calls and line segments are within budget (plan section 10).

The checklist grows: each time you reject something for a reason it doesn't cover, that reason becomes a new line.
