# CLAUDE.md: ECS course repo (parallax-labs-hq/ecs-course-repo)

Follows the AI Education guide's rules (parallax-labs-hq/ai-edu CLAUDE.md): the owner decides, Claude drafts; commits go straight to `main`, one commit per task, no branches or PRs; nothing is deleted without approval (superseded material goes to `archive/`).

## Course rules

- **Grade 8, edge level 1.** Mischievous, never menacing. Story world is Kestrel Bay (vela docs/labs/kestrel-bay.md): students are in Mr. Felix Arroyo's computer science class at Gullwing Middle School. Name every person, place and company at first mention.
- **Under-13 safe.** Hands-on AI only with district tools provisioned for under-13 use. Every AI activity has a no-AI path. Model training uses objects, drawings or sounds, never faces or voices. Students don't make AI images or video. Name AI by type, never by product.
- **Hooded figure in art is always seen from behind.**
- **Tools stay few:** Google Sites, CodeHS, spreadsheets and slides, Barobo + RoboBlocky.

## Student site (ecs.parallax-labs.org)

- `site-src/build.mjs` is the ECS edition of the course-site build (same marked + gray-matter pipeline and `site/` output as the AP course repos, but its own layout, theme and features; it is NOT copied from or to the AP repos).
- Rebuild and commit `site/` whenever course Markdown changes: `cd site-src`, `npm install`, `npm run build`.
- Unit pages come from `units/NN-*/README.md` front matter + Markdown. Any `## ` section whose heading contains "teacher" is left off the site.
- Spacefast Space "Exploring CS" (spc_5c827739154a48d78c2861aaa4b1532d), output directory `site`, private + noindex.
