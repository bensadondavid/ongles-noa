# Rappels WhatsApp

Chaque jour à 20 h, heure d'Israël, Inngest recherche les rendez-vous confirmés
du lendemain et crée un envoi indépendant pour chacun. Une réservation pour le
lendemain créée après 20 h déclenche immédiatement son rappel. Avant l'envoi,
le rendez-vous est rechargé depuis la base ; un rendez-vous annulé, déjà commencé
ou déjà rappelé n'est jamais envoyé.

## 1. Préparer Meta WhatsApp Business

1. Dans Meta for Developers, créer ou ouvrir une application **Business**, puis
   ajouter le produit **WhatsApp**.
2. Dans **WhatsApp > API Setup**, relever le **Phone number ID** (ce n'est pas le
   numéro de téléphone affiché).
3. Dans Meta Business Settings, créer un utilisateur système, lui attribuer
   l'application et le compte WhatsApp Business, puis générer un jeton permanent
   avec les permissions `whatsapp_business_messaging` et
   `whatsapp_business_management`.
4. Dans WhatsApp Manager, créer le modèle `appointment_reminder` dans les
   langues `fr`, `he` et `en`. Chaque corps doit avoir exactement deux variables,
   dans cet ordre :

   ```text
   Rappel : votre rendez-vous est prévu le {{1}} à {{2}}.
   ```

   Attendre que chaque traduction soit marquée **Approved**. La langue est
   choisie automatiquement à partir de la locale enregistrée sur le rendez-vous.
5. Dans la configuration WhatsApp de l'application Meta, renseigner le callback
   `https://VOTRE-DOMAINE/api/webhook/whatsapp`, choisir soi-même une longue
   valeur aléatoire comme token de vérification, puis s'abonner au champ
   `messages`.

## 2. Variables d'environnement

Copier les clés WhatsApp de `.env.example` dans `.env` pour le développement et
dans les variables du projet Vercel pour la production :

- `WHATSAPP_GRAPH_API_VERSION` : version Graph actuellement supportée par Meta,
  au format `vXX.X` ;
- `WHATSAPP_ACCESS_TOKEN` : jeton permanent de l'utilisateur système ;
- `WHATSAPP_PHONE_NUMBER_ID` : identifiant numérique relevé dans API Setup ;
- `META_APP_SECRET` : secret de l'application Meta, utilisé pour vérifier la
  signature `X-Hub-Signature-256` des webhooks ;
- `WHATSAPP_VERIFY_TOKEN` : secret choisi par vous et recopié à
  l'identique dans le formulaire de webhook Meta ;
- `WHATSAPP_APPOINTMENT_REMINDER_TEMPLATE` : `appointment_reminder` ;
- `WHATSAPP_REMINDERS_ENABLED` : garder `false` jusqu'au test final, puis `true`.

Ne jamais préfixer ces variables par `NEXT_PUBLIC_` et ne jamais committer le
jeton. Après toute modification sur Vercel, redéployer l'application.

Le webhook accepte le challenge `GET` de Meta et refuse tout événement `POST`
dont la signature ne correspond pas au secret de l'application.

## Incoming media and admin inbox

Apply `20261230140000_whatsapp_media` before deploying the new webhook and
dashboard. Legacy messages start as read. Media cannot be downloaded from
a message ID alone. The first signed delivery stores the separate media ID,
caption and available metadata without retaining the raw payload.

Connect the private Vercel Blob store to the project with the
`WHATSAPPBLOB_STORE_ID` variable and Vercel OIDC. Keep the public gallery
on its existing `BLOB_STORE_ID`. A local store ID alone does not authenticate
the SDK. Use an authorized Vercel development identity for integration tests.

Sync Inngest after deployment. `download-whatsapp-media` receives only a local
row ID. It requests a fresh Meta URL on each attempt. Pending imports older
than five minutes are checked at the start of each hour. The normal webhook
path still queues imports immediately. Failed downloads can be
retried from the conversation while Meta still has the file. Images are
limited to 5 MiB and audio, video and PDF files to 16 MiB each. The dashboard
uses native browser playback with a download fallback. Deleting a conversation
removes its private files.

Verify with a test contact, a captioned photo and a voice note. Confirm that
the files open only for administrators, that duplicates do not create extra
messages and that mobile playback works on the target device. Read badges
are shared across administrators and do not send Meta read receipts.

### Storage and retention

Apply both `20261230220000_whatsapp_voice_replies` and
`20261231001000_whatsapp_media_retention` in order before deployment. Sync
Inngest and check that `clean-whatsapp-media` is registered. Previously
stored incoming files get a full grace period starting at migration time.

Incoming JPEG and PNG images above 500,000 bytes are processed with Sharp
before private upload. The longest side is capped at 1,920 pixels in the
optimized version. Keep the original if decoding fails, the image exceeds
the decoder's pixel budget or the result would be larger.

The admin inbox warns at 600 MB of tracked WhatsApp files. This is a
snapshot of retained bytes in Postgres, excluding public gallery assets,
not a Vercel billing meter. One MB is 1,000,000 bytes. Every day at 04:00
Asia/Jerusalem the job deletes all photos stored for at least seven full
days, regardless of download history. If the initial snapshot reaches
750 MB, the job also removes the oldest remaining media over 90 days old,
including sent voice notes, until at most 600 MB remain or no eligible files
remain. Only the private store is targeted. Message text, captions, and
timestamps survive. There is no hard cap on recent media.

### Voice notes and quoted messages

Apply `20261230220000_whatsapp_voice_replies` before deploying the updated
inbox. Sync Inngest to activate the hourly recovery schedule. No additional
Blob credentials are required. The browser loads the same-origin encoder
from `/api/whatsapp/encoder` and requests microphone access on user interaction.
The recording stays in memory for preview until explicitly submitted.
Recording stops after 3 minutes or when the page is hidden. The server
accepts mono Ogg Opus notes up to 900 KiB to fit the default action limit.

Both text and voice replies require a customer message within 24 hours.
A selected quote must belong to that phone number. Without a selection,
the message is sent without a quote. The server stores the outgoing voice
note privately and uploads it to Meta by media ID for delivery. On ambiguous
delivery errors, check with the recipient before retrying to avoid duplicates.

Test with an authorized test contact on a microphone-enabled HTTPS device.
Check recording, preview, discard, delivery, private playback after refresh
and quoted replies in both directions. Check that the microphone stops
when leaving a conversation. Do not send real messages from automated tests.

## 3. Relier Inngest

L'endpoint du projet est `/api/inngest`. En production, renseigner
`INNGEST_EVENT_KEY` et `INNGEST_SIGNING_KEY`, puis synchroniser l'URL déployée
dans Inngest. Si Vercel Deployment Protection est actif, autoriser Inngest à
atteindre cet endpoint.

En local, lancer le site puis le Dev Server Inngest :

```bash
pnpm dev
npx inngest-cli@latest dev -u http://localhost:3000/api/inngest
```

## 4. Test de bout en bout

1. Utiliser d'abord un numéro destinataire autorisé par Meta si l'application est
   encore en mode test.
2. Créer un rendez-vous futur avec un numéro au format `+972...`, `05...` ou un
   autre format E.164 international.
3. Vérifier dans Inngest que les fonctions
   `schedule-daily-appointment-whatsapp-reminders`,
   `schedule-late-appointment-whatsapp-reminder` et
   `send-appointment-whatsapp-reminder` sont synchronisées.
4. Pour un test rapide après 20 h, créer un rendez-vous pour le lendemain :
   l'heure du rappel étant déjà passée, la fonction poursuit immédiatement.
5. Après réception du message de test et validation des trois langues, passer
   `WHATSAPP_REMINDERS_ENABLED=true` dans l'environnement de production.

Les erreurs Meta (modèle non approuvé, langue incorrecte, jeton expiré, numéro
non autorisé) apparaissent dans l'exécution Inngest et sont automatiquement
retentées par la plateforme.

Un envoi `accepted` dans Inngest signifie que Meta a accepté la demande, pas
que le message est livré. Dans les logs Vercel de `/api/webhook/whatsapp`,
chercher `whatsapp.message_status` : `sent`, `delivered`, `read` ou `failed`.
Le champ `messageId` permet de retrouver l'envoi Inngest ; `errorCodes` contient
les codes numériques Meta en cas d'échec. Aucun numéro, contenu de message ou
détail libre d'erreur n'est journalisé par ce diagnostic.

Test local du webhook (sans envoi réel) :
`node --experimental-strip-types --test tests/whatsapp-webhook.test.mjs`.

### Inbox display checks

Verify the unread filter, sidebar count, right swipe to quote, keyboard
access to the reply arrow and return-to-latest button with a long thread.
Calendar labels and estimated photo deletion times use Asia/Jerusalem.
The client link is shown only for a unique normalized client phone match.
Local numbers follow the booking form's Israeli default. The link does not
create or modify any account or booking. Voice playback loads on demand
and supports 1×, 1.5× and 2× without downloading every file on page load.
