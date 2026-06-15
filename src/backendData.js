const now = "2026-06-15T00:00:00.000Z";

export const seedData = {
  products: [
    product("starter-pack", "Starter Pack", "bundle", 29, "lifetime", "published", "Entry-level NextWave AI Academy bundle for creators getting started.", [
      "Foundational prompt templates",
      "AI creator workflow checklist",
      "Content idea prompts",
      "Visual prompt frameworks"
    ]),
    product("pro-pack", "Pro Pack", "bundle", 79, "lifetime", "published", "Advanced AI creator toolkit for prompt, visual, video, and monetization workflows.", [
      "Advanced prompt library",
      "Scene production planner",
      "Kling and Veo prompt packs",
      "Content monetization workflow"
    ]),
    product("prompt-library", "Prompt Library", "template_library", null, "lifetime", "published", "Reusable prompt examples for AI content production."),
    product("character-templates", "Character Templates", "template_pack", null, "lifetime", "published", "Character prompt structures for consistent AI personas and casts."),
    product("location-templates", "Location Templates", "template_pack", null, "lifetime", "published", "Scene and location prompt structures for visual generation."),
    product("lighting-cheatsheet", "Lighting Cheatsheet", "cheatsheet", null, "lifetime", "published", "Lighting terms and setups for cinematic AI image and video prompts."),
    product("camera-cheatsheet", "Camera Cheatsheet", "cheatsheet", null, "lifetime", "published", "Camera angles, lenses, framing, and movement references for prompts."),
    product("scene-production-planner", "Scene Production Planner", "planner", null, "lifetime", "published", "Planning worksheet for AI scene concepts, shot lists, and production assets."),
    product("kling-prompt-pack", "Kling Prompt Pack", "prompt_pack", null, "lifetime", "published", "Prompt pack tailored for Kling AI video generation."),
    product("veo-prompt-pack", "Veo Prompt Pack", "prompt_pack", null, "lifetime", "published", "Prompt pack tailored for Veo-style AI video generation."),
    product("voiceover-templates", "Voiceover Templates", "template_pack", null, "lifetime", "published", "Voiceover script templates for tutorials, ads, explainers, and social clips."),
    product("sound-design-templates", "Sound Design Templates", "template_pack", null, "lifetime", "published", "Sound design planning templates for AI video and short-form content."),
    product("ai-music-video-blueprint", "AI Music Video Blueprint", "course", null, "lifetime", "planned", "Plan and produce AI-assisted music videos from concept to final sequence."),
    product("content-monetization-guide", "Content Monetization Guide", "course", null, "lifetime", "planned", "Turn AI creative workflows into offers, products, services, and content channels.")
  ],
  courses: [
    course("ai-storytelling-fundamentals", "AI Storytelling Fundamentals", "ai-storytelling-fundamentals", "starter-pack", "storytelling", "beginner", "published", "Core story structure, scene planning, and narrative direction for AI creators."),
    course("prompt-engineering-for-creators", "Prompt Engineering for Creators", "prompt-engineering-for-creators", "starter-pack", "prompt_engineering", "beginner", "published", "Practical prompting patterns for image, video, voiceover, and content workflows."),
    course("beginner-ai-character-course", "Beginner AI Character Course", "beginner-ai-character-course", "pro-pack", "characters", "beginner", "published", "Build consistent AI characters with repeatable visual and personality traits."),
    course("mastering-nano-banana", "Mastering Nano Banana", "mastering-nano-banana", "pro-pack", "visual_generation", "intermediate", "published", "Creative workflows for Nano Banana image generation and iteration."),
    course("ai-music-video-blueprint", "AI Music Video Blueprint", "ai-music-video-blueprint", "ai-music-video-blueprint", "ai_video", "intermediate", "published", "Plan AI-assisted music videos from concept to final sequence."),
    course("content-monetization-guide", "Content Monetization Guide", "content-monetization-guide", "content-monetization-guide", "monetization", "intermediate", "published", "Turn AI creative workflows into offers, products, services, and content channels."),
    course("digital-product-builder", "Digital Product Builder", "digital-product-builder", "pro-pack", "products", "intermediate", "planned", "Package prompts, templates, and creative systems into sellable digital products."),
    course("gemini-omni-masterclass", "Gemini Omni Masterclass", "gemini-omni-masterclass", "pro-pack", "multimodal_ai", "advanced", "planned", "Use multimodal AI for research, planning, content, and production workflows."),
    course("veo-masterclass", "Veo Masterclass", "veo-masterclass", "pro-pack", "ai_video", "advanced", "planned", "Create stronger AI video prompts, scenes, and visual continuity for Veo workflows."),
    course("advanced-prompt-engineering-part-2", "Advanced Prompt Engineering Part 2", "advanced-prompt-engineering-part-2", "pro-pack", "prompt_engineering", "advanced", "planned", "Advanced prompt systems, testing patterns, and reusable prompt products.")
  ],
  customers: [
    {
      id: "demo_customer_001",
      name: "Demo Customer",
      email: "demo.customer@example.com",
      status: "active",
      tags: ["starter-pack", "pro-pack", "demo"],
      lifetime_value: 108,
      created_at: now,
      updated_at: now
    }
  ],
  orders: [
    {
      id: "order_demo_001",
      customer_id: "demo_customer_001",
      product_id: "starter-pack",
      amount: 29,
      currency: "USD",
      status: "paid",
      payment_provider: "stripe",
      created_at: now
    },
    {
      id: "order_demo_002",
      customer_id: "demo_customer_001",
      product_id: "pro-pack",
      amount: 79,
      currency: "USD",
      status: "paid",
      payment_provider: "stripe",
      created_at: now
    }
  ],
  enrollments: [
    {
      id: "enrollment_demo_001",
      customer_id: "demo_customer_001",
      course_id: "prompt-engineering-for-creators",
      status: "active",
      progress_percent: 64,
      started_at: now,
      completed_at: null
    },
    {
      id: "enrollment_demo_002",
      customer_id: "demo_customer_001",
      course_id: "ai-storytelling-fundamentals",
      status: "active",
      progress_percent: 35,
      started_at: now,
      completed_at: null
    }
  ],
  leads: [
    {
      id: "lead_demo_001",
      name: "Demo Lead",
      email: "demo.lead@example.com",
      source: "starter_pack_landing_page",
      status: "new",
      interest: "Starter Pack",
      notes: "Interested in beginner AI creator workflows.",
      created_at: now,
      updated_at: now
    }
  ],
  followUpTasks: []
};

function product(id, name, type, price, billing, status, description, features = []) {
  return {
    id,
    name,
    type,
    price,
    currency: "USD",
    billing,
    status,
    description,
    features,
    created_at: now,
    updated_at: now
  };
}

function course(id, title, slug, productId, topic, level, status, description) {
  return {
    id,
    title,
    slug,
    product_id: productId,
    topic,
    level,
    status,
    description,
    lessons: [
      { id: `${id}-lesson-1`, title: "Overview", duration_minutes: 8 },
      { id: `${id}-lesson-2`, title: "Workflow", duration_minutes: 18 },
      { id: `${id}-lesson-3`, title: "Implementation", duration_minutes: 22 }
    ],
    created_at: now,
    updated_at: now
  };
}
