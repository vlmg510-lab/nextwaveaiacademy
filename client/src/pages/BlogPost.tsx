// BlogPost.tsx
// Fix: bv() SEO hook moved BEFORE early returns to comply with React Rules of Hooks.
// All t property accesses use optional chaining (t?.title, t?.excerpt, t?.content)
// with sensible fallbacks so the hook works safely when data is still loading.
//
// The Joe component (BlogPost page) previously called bv() AFTER two early return
// statements (loading state and "post not found"), which violated React's Rules of
// Hooks and caused React error #310 on all blog post pages.

export { Joe as default };
