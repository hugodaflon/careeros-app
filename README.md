# CareerOS SaaS — Inteligência de Carreira & CRM de Vagas

Aplicação web multiusuário construída com **React + Vite + TypeScript + Tailwind CSS** e backend **Supabase** (Postgres + Auth + RLS + Edge Functions).

## Recursos

- **Multiusuário isolado por RLS:** cada conta enxerga apenas seu perfil, vagas e histórico.
- **Onboarding guiado em 4 passos + Meu Perfil:** dados, formação, experiência (Fonte Única da Verdade), D&I opcional, trilhas-alvo, senioridade, modelos, pisos salariais e travas.
- **Pipeline Kanban (7 etapas):** drag-and-drop, badge compacto de salário Glassdoor, edição inline de `proxima_etapa`, carimbo automático de atualização e trava de networking pós-`Inscrito`.
- **Varredura de Vagas na Nuvem:** Edge Function `job-sweep` consultando Gupy e Remotive com deduplicação e filtro anti-Banco de Talentos.
- **Motor de IA Híbrido (Freemium + BYOK Ilimitado):** cota diária gratuita via `GEMINI_API_KEY` do projeto OU uso ilimitado quando o usuário informa sua própria Gemini API Key (armazenada em `private.user_secrets`).
- **Assistente de LinkedIn (4 personas) + Análise de Fit:** gera convites (`<= 280 chars`, sem travessão longo), `[Follow-up pós-conexão]` e links diretos de busca por persona.
- **Radar Gmail (OAuth 1 clique):** leitura `gmail.readonly` para detectar testes, entrevistas e negativas e atualizar o Kanban automaticamente.

## Deploy na Vercel (1 clique)

1. Importe este repositório em https://vercel.com/new.
2. Framework Preset: **Vite** (`npm run build`, saída `dist`).
3. Opcionalmente defina `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY` (já configurados como default).
4. Adicione a URL final da Vercel em **Supabase → Authentication → URL Configuration → Redirect URLs**.
