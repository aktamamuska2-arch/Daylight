# PROJECT: DAYLIGHT
## Desktop-First Personal Productivity Workspace

Act as a senior product designer, frontend architect, and full-stack engineer. Build a polished, functional productivity application named **Daylight**.

This application is designed primarily for Windows desktop users. It must feel like a floating desktop productivity widget rather than a conventional website.

### 1. TECHNICAL STACK

Use the following stack:

- Framework: React
- Language: TypeScript
- Build tool: Vite
- Styling: Tailwind CSS
- Icons: Lucide React
- State management: Zustand
- Local persistence: IndexedDB using Dexie.js
- AI integration: Groq API
- Backend: Node.js server-side runtime provided by Google AI Studio
- Date handling: date-fns

Architecture requirements:

- Use modular, reusable React components.
- Separate UI, business logic, data services, and AI services.
- Avoid placing the entire application inside one component.
- Use TypeScript interfaces for all important data structures.
- Implement proper loading, error, and empty states.
- Keep the architecture compatible with future migration to Tauri 2 for native Windows desktop packaging.
- Do not introduce unnecessary authentication or cloud synchronization.

### 2. PRODUCT IDENTITY

Application name: Daylight

Product concept:
A personal command center combining daily scheduling, task management, notes, reminders, and an AI assistant.

Design philosophy:
- Minimalist
- Elegant
- Dark
- Desktop-first
- Information-dense but visually breathable
- Subtle animations
- Professional productivity software aesthetic

Avoid generic SaaS dashboard styling.

### 3. HYBRID WINDOW EXPERIENCE

Implement two visual modes:

A. COMPACT MODE
- Default dimensions: approximately 420 × 680 px.
- Narrow floating-widget layout.
- Dashboard optimized for quick information access.
- Compact navigation.
- Quick task creation.
- Quick note creation.
- Upcoming schedule.
- AI assistant shortcut.
- Support responsive resizing.

B. EXPANDED MODE
- Default dimensions: approximately 1000 × 720 px.
- Full productivity workspace.
- Sidebar navigation.
- Main content area.
- More detailed calendar, notes, and task management.
- Expanded AI assistant interface.

Provide a smooth transition between both modes.

Important:
This is initially a React application running in Google AI Studio. Do not falsely simulate native Windows always-on-top, system tray, global shortcuts, or native notifications. Create clean platform adapters/interfaces for these features so they can be implemented later through Tauri 2.

### 4. VISUAL DESIGN SYSTEM

Use a sophisticated dark theme.

Suggested palette:
- Main background: #111218
- Secondary background: #191B24
- Card background: #20232E
- Elevated surface: #292C39
- Primary accent: #9990FF
- Secondary accent: #77B9E8
- Main text: #F1F1F5
- Secondary text: #9699AA
- Success: #6BCB9B
- Warning: #E8B96F
- Danger: #E47780

Design characteristics:
- Rounded corners between 10–16 px.
- Subtle borders.
- Restrained shadows.
- Consistent spacing.
- Elegant typography.
- Small, meaningful icons.
- Smooth hover and focus transitions.
- Avoid excessive gradients, glowing effects, and glassmorphism.
- Support keyboard navigation and accessible contrast.

Use Lucide icons consistently.

### 5. APPLICATION MODULES

Create the following navigation:

1. Overview
2. Schedule
3. Tasks
4. Notes
5. AI Assistant
6. Settings

#### A. OVERVIEW

Display:
- Current date and time.
- Personalized greeting.
- Today's schedule.
- Upcoming activities.
- Pending tasks.
- Completed tasks.
- Quick notes.
- Daily productivity summary.
- AI assistant shortcut.

The dashboard must prioritize today's information.

#### B. SCHEDULE

Implement a functional schedule manager.

Features:
- Daily calendar.
- Weekly calendar.
- Create, edit, and delete events.
- Start and end time.
- All-day events.
- Event categories.
- Event descriptions.
- Reminder configuration.
- Mark events as completed.

Prevent invalid date ranges.

Use a clean calendar interface with clear time indicators.

#### C. TASK MANAGER

Implement:
- Create tasks.
- Edit tasks.
- Delete tasks.
- Mark tasks as completed.
- Priority levels: Low, Medium, High.
- Status: Pending, In Progress, Completed.
- Optional deadline.
- Categories.
- Subtasks.
- Search and filtering.

Display tasks in an elegant list and provide an optional board-style view.

#### D. NOTES MANAGER

Implement a lightweight but functional note-taking system.

Features:
- Create and edit notes.
- Markdown support.
- Auto-save.
- Folders.
- Tags.
- Search.
- Favorite notes.
- Recently updated notes.
- Creation and modification timestamps.

Implement debounced autosaving and clearly indicate whether a note is saved, saving, or failed to save.

Preserve note content when navigating between pages.

#### E. AI ASSISTANT

Create a dedicated AI chat interface powered by Groq.

Capabilities:
- General conversation.
- Summarize notes.
- Organize tasks.
- Suggest daily schedules.
- Convert natural language into structured tasks.
- Convert natural language into calendar events.
- Answer questions about explicitly selected productivity data.

Example instruction:

"Schedule mathematics study tomorrow at 8 AM for two hours, then add a 30-minute break."

Expected workflow:
1. Send the instruction to Groq.
2. Interpret the user's intention.
3. Generate structured JSON.
4. Validate the generated data.
5. Display a preview of proposed changes.
6. Ask for user confirmation.
7. Save the approved changes to the local database.

Never execute destructive or data-changing AI actions without user confirmation.

Provide:
- Chat history.
- New conversation.
- Clear conversation.
- Loading indicator.
- Cancel generation.
- Error handling.
- Markdown rendering.
- Code block rendering.

### 6. GROQ API INTEGRATION

Use the OpenAI-compatible Groq endpoint:

Base URL:
https://api.groq.com/openai/v1

Chat endpoint:
POST /chat/completions

Model:
Make the model configurable through Settings. Do not hardcode an obsolete model ID.

Implement:
- Model selection.
- API connection testing.
- Streaming responses where supported.
- Request timeout.
- Retry handling.
- HTTP 401, 403, 429, and 5xx handling.
- Structured JSON responses for productivity actions.

SECURITY REQUIREMENTS:

- Never expose GROQ_API_KEY in frontend JavaScript.
- Never store API keys in localStorage or IndexedDB.
- Implement a server-side API proxy.
- Read GROQ_API_KEY from the server-side environment secret.
- Provide clear setup instructions when the secret is missing.
- Do not send all notes or personal data to Groq automatically.
- Only transmit the minimum context necessary for the user's request.

### 7. LOCAL DATA PERSISTENCE

Use IndexedDB with Dexie.js for the initial browser implementation.

Create data stores for:
- Tasks
- Events
- Notes
- Tags
- Chat sessions
- Chat messages
- Application preferences
- Reminder records

Requirements:
- Data persists after browser reloads.
- CRUD operations work.
- Use unique IDs.
- Handle database errors.
- Use transactions where appropriate.
- Add export and import functionality.
- Avoid using localStorage as the primary database.

Create a database abstraction layer so the storage implementation can later be replaced with SQLite through Tauri without rewriting the UI.

### 8. REMINDERS

Implement a browser-compatible reminder service for the initial prototype.

Features:
- Schedule reminders.
- Show reminder indicators inside the application.
- Request notification permission when needed.
- Prevent duplicate notifications.
- Handle overdue reminders.

Create a ReminderProvider interface for future native Windows notification integration.

Clearly communicate that reliable background reminders after the browser is closed require native desktop integration.

### 9. SETTINGS

Include:
- Groq API connection status.
- Model configuration.
- Theme preference.
- Compact/Expanded default mode.
- Default window dimensions as desktop configuration preferences.
- Reminder preferences.
- Data export.
- Data import.
- Application information.

### 10. USER EXPERIENCE

Implement:
- Functional navigation.
- Keyboard-friendly controls.
- Search.
- Empty states.
- Confirmation dialogs.
- Toast notifications.
- Loading skeletons.
- Error boundaries.
- Responsive layouts.
- Autosave indicators.

Do not create decorative buttons that do nothing.

Every visible interactive element must have a meaningful action.

### 11. CODE QUALITY

Use a maintainable project structure:

src/
  app/
  components/
    ui/
    layout/
  features/
    dashboard/
    schedule/
    tasks/
    notes/
    assistant/
    settings/
  services/
    database/
    groq/
    reminders/
    platform/
  stores/
  hooks/
  types/
  utils/
  styles/

Keep components modular.

Implement real application functionality rather than hardcoded mock interactions.

Seed data may be used for the initial preview, but provide a way to remove it.

Do not silently replace real functionality with dummy data.

### 12. IMPLEMENTATION PRIORITIES

Build the application in this order:

Phase 1:
- Complete dark design system.
- Compact and Expanded interfaces.
- Navigation.
- Dashboard.
- Responsive layouts.

Phase 2:
- IndexedDB persistence.
- Tasks CRUD.
- Schedule CRUD.
- Notes CRUD.
- Search and filtering.

Phase 3:
- Groq server-side integration.
- AI chat.
- Structured AI actions.
- Confirmation workflow.

Phase 4:
- Reminder service.
- Settings.
- Export/import.
- Error handling.
- Final testing.

### 13. FINAL EXPECTATION

Deliver a working React application with a polished desktop-first interface.

Prioritize actual functionality, data persistence, clean architecture, and excellent visual design.

Do not stop after generating a static mockup.

Do not merely describe the implementation. Build the application, run it, inspect the live preview, and fix any compilation or runtime errors you can identify.

Keep the project compatible with future Tauri 2 integration so it can eventually become a standalone Windows desktop application.