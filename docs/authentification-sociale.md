# Connexion Google et Apple

L’application utilise Supabase Auth pour proposer Google et Apple (Connexion avec Apple/iCloud), en plus de l’inscription par e-mail qui reste disponible.

Pour activer ces options :

1. Dans le tableau de bord Supabase, ouvrez **Authentication → Sign In / Providers → Google**, activez le fournisseur et renseignez le **Google OAuth Client ID** et le **Client Secret** créés dans Google Cloud Console.
2. Dans Google Cloud Console, configurez l’écran de consentement OAuth et ajoutez l’URI de rappel affichée par Supabase dans les URI de redirection autorisées du client OAuth. Elle ressemble à `https://<project-ref>.supabase.co/auth/v1/callback`.
3. Dans Supabase, ajoutez l’adresse de votre application locale (par exemple `http://localhost:5173/**`) et celle de production à **Authentication → URL Configuration → Redirect URLs**. Le paramètre `redirect_to` de la capture est l’adresse où l’application reprend après l’authentification ; ce n’est pas l’URI de rappel Google.
4. Répétez la configuration du fournisseur Apple dans Supabase et dans le portail Apple Developer si vous souhaitez aussi activer Apple/iCloud.

L’erreur `Unsupported provider: provider is not enabled` signifie précisément que Google n’est pas activé dans le projet Supabase utilisé par l’application. Les boutons de l’application ne peuvent pas activer ce fournisseur : il faut enregistrer les identifiants OAuth côté Supabase. Ne mettez jamais le client secret Google dans le code ou dans une variable `VITE_`.

Un nouveau compte créé avec Google ou Apple reçoit le rôle client par défaut. Les coordonnées complémentaires peuvent être renseignées plus tard dans « Mon profil ».
