/**
 * Every stylesheet of the app, in its cascade order. App imports this first, so the
 * lazily loaded views (Physical, Inventory, Trace, Device models) keep their styles in
 * the main stylesheet, in the same order as before they were lazy: rules of equal
 * weight still win as they did. A new stylesheet goes here too, where it belongs.
 */
import '../shared/theme.css'
import '../features/frame/frame.css'
import '../features/map/map.css'
import '../features/settings/settings.css'
import '../features/find/find.css'
import '../features/frame/shortcuts.css'
import '../features/inspector/inspector.css'
import '../features/networks/networks.css'
import '../features/patching/location-picker.css'
import '../features/planning/editing.css'
import '../features/details/details.css'
import '../features/paths/pathBar.css'
import '../features/patching/patching.css'
import '../features/planning/addbox.css'
import '../features/planning/planning.css'
import '../features/physical/physical.css'
import '../features/inventory/inventory.css'
import '../features/trace/trace.css'
import '../features/models/models.css'
import '../features/planning/changes.css'
import '../features/account/account.css'
import '../features/users/users.css'
import '../features/audit/audit.css'
import '../features/approval/approval.css'
import './styles.css'
import '../features/frame/statusline.css'
import '@xyflow/react/dist/style.css'
