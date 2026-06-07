export const demoProducts = [
  {
    id: "starter-pack",
    name: "Starter Pack",
    type: "bundle",
    price: 29,
    currency: "USD",
    billing: "lifetime",
    description: "Entry-level NextWave AI Academy bundle for creators getting started."
  },
  {
    id: "pro-pack",
    name: "Pro Pack",
    type: "bundle",
    price: 79,
    currency: "USD",
    billing: "lifetime",
    description: "Expanded lifetime bundle for creators building a full AI content workflow."
  },
  {
    id: "prompt-library",
    name: "Prompt Library",
    type: "template_library",
    description: "Reusable prompt examples for AI content production."
  },
  {
    id: "character-templates",
    name: "Character Templates",
    type: "template_pack",
    description: "Character prompt structures for consistent AI personas and casts."
  },
  {
    id: "location-templates",
    name: "Location Templates",
    type: "template_pack",
    description: "Scene and location prompt structures for visual generation."
  },
  {
    id: "lighting-cheatsheet",
    name: "Lighting Cheatsheet",
    type: "cheatsheet",
    description: "Lighting terms and setups for cinematic AI image and video prompts."
  },
  {
    id: "camera-cheatsheet",
    name: "Camera Cheatsheet",
    type: "cheatsheet",
    description: "Camera angles, lenses, framing, and movement references for prompts."
  },
  {
    id: "scene-production-planner",
    name: "Scene Production Planner",
    type: "planner",
    description: "Planning worksheet for AI scene concepts, shot lists, and production assets."
  },
  {
    id: "kling-prompt-pack",
    name: "Kling Prompt Pack",
    type: "prompt_pack",
    description: "Prompt pack tailored for Kling AI video generation."
  },
  {
    id: "veo-prompt-pack",
    name: "Veo Prompt Pack",
    type: "prompt_pack",
    description: "Prompt pack tailored for Veo-style AI video generation."
  },
  {
    id: "voiceover-templates",
    name: "Voiceover Templates",
    type: "template_pack",
    description: "Voiceover script templates for tutorials, ads, explainers, and social clips."
  },
  {
    id: "sound-design-templates",
    name: "Sound Design Templates",
    type: "template_pack",
    description: "Sound design planning templates for AI video and short-form content."
  }
];

export const demoCourseModules = [
  {
    id: "ai-storytelling-fundamentals",
    title: "AI Storytelling Fundamentals",
    status: "published",
    level: "beginner",
    description: "Core story structure, scene planning, and narrative direction for AI creators."
  },
  {
    id: "prompt-engineering-for-creators",
    title: "Prompt Engineering for Creators",
    status: "published",
    level: "beginner",
    description: "Practical prompting patterns for image, video, voiceover, and content workflows."
  },
  {
    id: "beginner-ai-character-course",
    title: "Beginner AI Character Course",
    status: "published",
    level: "beginner",
    description: "Build consistent AI characters with repeatable visual and personality traits."
  },
  {
    id: "mastering-nano-banana",
    title: "Mastering Nano Banana",
    status: "published",
    level: "intermediate",
    description: "Creative workflows for Nano Banana image generation and iteration."
  },
  {
    id: "ai-music-video-blueprint",
    title: "AI Music Video Blueprint",
    status: "published",
    level: "intermediate",
    description: "Plan and produce AI-assisted music videos from concept to final sequence."
  },
  {
    id: "content-monetization-guide",
    title: "Content Monetization Guide",
    status: "published",
    level: "intermediate",
    description: "Turn AI creative workflows into offers, products, services, and content channels."
  },
  {
    id: "digital-product-builder",
    title: "Digital Product Builder",
    status: "published",
    level: "intermediate",
    description: "Package prompts, templates, and creative systems into sellable digital products."
  }
];

export function searchDemoCollection(items, input, fields) {
  const query = input.query.toLowerCase();
  const status = input.status?.toLowerCase();
  const limit = input.limit || 10;

  const matches = items.filter((item) => {
    if (status && String(item.status || "").toLowerCase() !== status) return false;

    return fields.some((field) => (
      String(item[field] || "").toLowerCase().includes(query)
    ));
  });

  return {
    items: matches.slice(0, limit),
    total: matches.length,
    next_cursor: matches.length > limit ? String(limit) : null,
    source: "demo"
  };
}

export function getDemoCustomerSummaryData(customerId) {
  return {
    customer: {
      id: customerId,
      name: "Demo Customer",
      email: "demo.customer@example.com",
      status: "demo"
    },
    orders: [
      {
        id: "demo_order_001",
        status: "paid",
        payment_status: "paid",
        amount_total: 499,
        product_name: "NextWave AI Academy Demo Enrollment"
      }
    ],
    enrollments: [
      {
        id: "demo_enrollment_001",
        status: "active",
        course_name: "AI Foundations Demo Course",
        progress_percent: 64
      }
    ],
    activity: [
      {
        id: "demo_activity_001",
        type: "course_progress",
        description: "Completed the demo course module.",
        occurred_at: "2026-01-01T00:00:00.000Z"
      }
    ]
  };
}
