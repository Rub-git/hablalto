# Hablalto - So All May Hear

Real-time translation web application for bilingual churches (English ↔ Spanish and more). Accessible from mobile phones without installing apps.

**App Name:** Hablalto
**Tagline:** So all may hear. / Para que todos escuchen.

## Overview

This application captures live audio from a pastor's microphone, transcribes it to text in real-time, translates automatically to multiple languages, and displays subtitles on congregation members' phones.

## Architecture

- **Frontend**: React with TypeScript, Tailwind CSS, shadcn/ui components
- **Backend**: Node.js with Express
- **Database**: PostgreSQL (Drizzle ORM)
- **Real-time Communication**: WebSockets (native ws library)
- **System Dependencies**: ffmpeg (for audio format conversion)
- **AI Services**: OpenAI (Replit AI Integrations)
  - Speech-to-Text: gpt-4o-mini-transcribe
  - Translation: gpt-4o-mini
- **Authentication**: Session-based with express-session + connect-pg-simple

## Key Features

1. **Home Page** (`/`):
   - Landing page with features overview
   - Internationalized (English/Spanish UI)
   - Language switcher in header
   - Footer with links to legal pages

2. **Pricing Page** (`/pricing`):
   - Three subscription tiers (Basic $30, Pro $50, Unlimited $80)
   - Feature comparison
   - Stripe checkout integration
   - Contact link for questions

3. **Auth Page** (`/auth`):
   - Login/Register tabs
   - Church registration with admin user
   - Session-based authentication

4. **Dashboard** (`/dashboard`):
   - Church admin dashboard
   - View subscription status
   - Start translation sessions
   - Manage account

5. **Admin Page** (`/admin`): 
   - Start/stop translation recording
   - Select source language (7 languages)
   - View live transcription
   - Share viewer link with congregation
   - Monitor connected viewers

6. **Viewer Page** (`/viewer`):
   - Select target language (7 languages)
   - View live translated subtitles
   - Subtitle history
   - Connection status indicator

7. **Contact Page** (`/contact`):
   - Contact form (name, email, subject, message)
   - Contact information display
   - Bilingual support

8. **Privacy Policy** (`/privacy`):
   - Privacy policy sections
   - Bilingual (English/Spanish)

9. **Terms of Service** (`/terms`):
   - Terms and conditions
   - Bilingual (English/Spanish)

## Supported Languages

- English (en)
- Spanish (es)
- Portuguese (pt)
- French (fr)
- Korean (ko)
- Chinese (zh)
- Tagalog (tl)

## Database Schema

### Users Table
- id, email, password, name, churchId, role, createdAt, updatedAt

### Churches Table
- id, name, slug, adminEmail, planId, stripeCustomerId, stripeSubscriptionId, subscriptionStatus, maxViewers, createdAt, updatedAt

### Translation Sessions Table
- id, churchId, sourceLanguage, isActive, startedAt, endedAt, viewerCount

## Technical Details

### WebSocket Events

**Admin to Server:**
- `admin_join`: Join as admin with source language
- `audio_chunk`: Send audio chunk (base64 WebM)
- `end_session`: End translation session

**Viewer to Server:**
- `viewer_join`: Join as viewer with target language
- `change_language`: Change target language

**Server to Clients:**
- `session_status`: Translation session active/inactive
- `viewer_count`: Number of connected viewers (admin only)
- `transcription_result`: Original transcription (admin only)
- `subtitle`: Translated subtitle (viewers only)

### Audio Processing

1. Browser captures audio via Web Audio API
2. Audio sent in 2-second chunks as WebM/Opus
3. Server transcribes using OpenAI Whisper
4. Text translated to active viewer languages only (cost optimization)
5. Subtitles broadcast via WebSocket

### API Endpoints

- `POST /api/auth/register` - Register new church + admin
- `POST /api/auth/login` - Login
- `GET /api/auth/me` - Get current user
- `POST /api/auth/logout` - Logout
- `GET /api/church` - Get current user's church
- `GET /api/session` - Get active translation session

### Stripe API Endpoints

- `GET /api/stripe/publishable-key` - Get Stripe publishable key
- `GET /api/stripe/products` - List available products
- `GET /api/stripe/prices` - List prices with product info
- `POST /api/stripe/create-checkout-session` - Create Stripe checkout session
- `POST /api/stripe/customer-portal` - Create customer portal session

## File Structure

```
client/src/
├── components/
│   ├── language-switcher.tsx  # UI language switcher
│   └── footer.tsx             # Footer with legal links
├── lib/
│   ├── i18n.ts               # Translations (EN/ES)
│   └── language-context.tsx  # Language context provider
├── pages/
│   ├── home.tsx              # Landing page
│   ├── pricing.tsx           # Pricing page with Stripe
│   ├── auth.tsx              # Login/Register
│   ├── dashboard.tsx         # Admin dashboard
│   ├── admin.tsx             # Translation control panel
│   ├── viewer.tsx            # Subtitle display
│   ├── contact.tsx           # Contact form
│   ├── privacy.tsx           # Privacy policy
│   └── terms.tsx             # Terms of service
└── App.tsx                   # Routes + providers

server/
├── routes.ts                 # API routes + auth
├── stripeClient.ts           # Stripe SDK initialization
├── stripeRoutes.ts           # Stripe API endpoints
├── stripeService.ts          # Stripe business logic
├── webhookHandlers.ts        # Stripe webhook processing
├── storage.ts                # DB storage layer
├── websocket.ts              # WebSocket server
├── db.ts                     # Database connection
└── index.ts                  # Server entry

scripts/
└── seed-products.ts          # Create Stripe products

shared/
└── schema.ts                 # DB schemas + TypeScript types
```

## Running the Application

The application runs with `npm run dev` which starts both the backend Express server and frontend Vite dev server on port 5000.

## Environment Variables

Required:
- `DATABASE_URL` - PostgreSQL connection string
- `SESSION_SECRET` - Session encryption secret

## Stripe Configuration Note

Stripe is currently running in TEST MODE via the Replit connector. The connector's API key (hrpy-tdt...obgz) is not a valid Stripe live key. To enable live payments:
1. User needs to provide valid Stripe live API keys (STRIPE_SECRET_KEY starting with sk_live_ and STRIPE_PUBLISHABLE_KEY starting with pk_live_) as secrets
2. The server code in server/stripeClient.ts and server/stripeRoutes.ts needs to be updated to use these manual keys instead of the connector
3. Products need to be re-seeded in live mode after switching keys
4. The Replit Stripe connector was dismissed by the user multiple times - manual key configuration is preferred

## User Preferences

- Theme: Spiritual purple/blue color scheme
- Mobile-first responsive design
- No app installation required
- Simple, clean interface for non-technical users
- Bilingual website interface (English/Spanish)
