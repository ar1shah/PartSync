import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// eslint-config-next 16 ships native flat configs; wrapping them in
// FlatCompat makes ESLint crash on a circular plugin reference.
const eslintConfig = [
  ...nextVitals,
  ...nextTs,
  {
    ignores: [".next/**", "node_modules/**", "next-env.d.ts", "supabase/functions/**"],
  },
  {
    rules: {
      // React Compiler rules new in eslint-plugin-react-hooks 7. Lint never
      // ran with them (the old config crashed), and the existing hits predate
      // this config fix, so they warn for now instead of failing the build.
      "react-hooks/set-state-in-effect": "warn",
      "react-hooks/refs": "warn",
      "react-hooks/purity": "warn",
      "@typescript-eslint/no-unused-vars": [
        "warn",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
    },
  },
];

export default eslintConfig;
