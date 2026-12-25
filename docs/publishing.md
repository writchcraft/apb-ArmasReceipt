# Making the site public

The site is tested on every push. It is only deployed once the repository is public.

1. Make the repository public:

   ```bash
   gh repo edit writchcraft/apb-ArmasLedger --visibility public --accept-visibility-change-consequences
   ```

2. Turn on GitHub Pages with GitHub Actions as the source:

   ```bash
   gh api -X POST repos/writchcraft/apb-ArmasLedger/pages -f build_type=workflow
   ```

3. Deploy:

   ```bash
   gh workflow run site.yml -R writchcraft/apb-ArmasLedger
   ```

4. When the run finishes, open <https://writchcraft.github.io/apb-ArmasLedger/>, check it, and show the link on the repository page:

   ```bash
   gh repo edit writchcraft/apb-ArmasLedger --homepage https://writchcraft.github.io/apb-ArmasLedger/
   ```

5. Add the same link near the top of the README.
