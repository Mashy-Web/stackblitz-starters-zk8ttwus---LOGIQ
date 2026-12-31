# Arkendon v2

Rebuild of Arkendon as a web and desktop app sharing one codebase.

| Folder | Contents |
|---|---|
| `packages/core` | Curriculum and revision rules |
| `apps/web` | React web app |
| `apps/desktop` | Electron shell around the built web app |
| `supabase` | Database migrations and tests |

```sh
npm install
npm run dev        # web app with live reload, in practice mode unless Supabase is set up
npm run desktop    # build the web app and open it in Electron
npm test           # rules, plus migrations and access rules in an in-process PostgreSQL
npm run typecheck
```

## Practice mode and Supabase

Without Supabase settings, `npm run dev` uses practice mode: accounts and progress are saved in your browser only, and any password works. Production builds never use practice mode.

To use a real project, apply the files in `supabase/migrations` in order (for example in the Supabase SQL editor), copy `apps/web/.env.example` to `apps/web/.env.local`, fill it in, and restart. Also add the app's address to the project's allowed redirect URLs. The desktop app is a production build, so it needs these settings too.

The migrations have not been applied to the live Supabase project. Apply them to a test project first: they add a trigger to `auth.users`, so an error there would block sign-ups.

## Desktop app on Windows

Windows Smart App Control blocks unsigned programs, including Electron's development build, with "An Application Control policy has blocked this file". Where it is on, use `npm run dev` for day-to-day work and test the desktop app on another machine or a signed build.
