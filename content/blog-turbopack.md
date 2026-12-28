---
id: blog-turbopack
title: "Blog: Why Turbopack breaks MDX syntax highlighting"
type: blog
url: https://www.salmanrahman.com/blog/turbopack-mdx-syntax-highlighting
tags: [nextjs, turbopack, mdx, shiki, debugging]
---
## Problem and fix
Turbopack, the default in Next.js 16, cannot accept function-valued plugin options, so rehype-pretty-code transformers fail. Salman's fix is to highlight in a Server Component with Shiki through a `pre` override in mdx-components.tsx, which ships no client JavaScript.
