# HireFlow CRM — bruikbare versie 3.1

Deze versie slaat gegevens echt op en is geschikt voor dagelijks gebruik.

## Werkend
- Account aanmaken, inloggen en uitloggen
- Beveiliging per gebruiker via Supabase RLS
- Bestaande bedrijven laden uit Supabase
- Eerste 20 bedrijven automatisch toevoegen bij een leeg account
- Bedrijven toevoegen, bewerken en verwijderen
- Status/pipeline direct wijzigen
- Contactgegevens, vacatures, notities en follow-updatums opslaan
- Live dashboardstatistieken
- Zoekfunctie
- PWA-manifest voor telefoon

## Installatie

### 1. GitHub
Upload alle bestanden uit deze map naar de root van je repository en overschrijf de bestaande code.

### 2. Vercel
Gebruik:
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`

Verwijder oude `VITE_...` variabelen alleen wanneer ze niet meer door een ander project worden gebruikt.

### 3. Supabase
Voer `supabase/make-usable.sql` volledig uit in SQL Editor.

Dit script is gemaakt om ook een bestaande `companies`-tabel uit eerdere versies veilig aan te vullen.

### 4. Authenticatie
In Supabase: Authentication → Providers → Email moet ingeschakeld zijn.
Voor direct testen kun je onder Authentication → Sign In / Providers de verplichte e-mailbevestiging tijdelijk uitschakelen. Anders bevestig je eerst de ontvangen e-mail.

### 5. Deploy
Na de GitHub-commit start Vercel automatisch een nieuwe deployment.
