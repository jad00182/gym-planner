import dotenv from "dotenv";
import { TrainingPlan, UserProfile } from "../types";
import OpenAI from "openai";

dotenv.config();

const apiKey = process.env.OPEN_ROUTER_KEY;

export async function generateTrainingPlan(profile: UserProfile | Record<string, any>): Promise<Omit<TrainingPlan, "id" | "userId" | "version" | "createdAt">> {
    const normalizedProfile: UserProfile = {
        goal: profile.goal || "bulk",
        experience: profile.experience || "intermidiate",
        daysPerWeek: profile.daysPerWeek || 4,
        sessionLength: profile.sessionLength || 60,
        equipment: profile.equipment || "full_gym",
        injuries: profile.injuries || null,
        preferredSplit: profile.preferredSplit || "upper_lower"
    }

    if (!apiKey) {
        throw new Error("OpenRouter API key is not defined");
    }

    const openai = new OpenAI({
        apiKey,
        baseURL: "https://openrouter.ai/api/v1",
        defaultHeaders: {
            "HTTP-Referer": process.env.BASE_URL || "http://localhost:3001",
            "X-Title": "Gym Planner Generator",
        }
    })

    const prompt = buildPrompt(normalizedProfile);

    try {
        const completion = await openai.chat.completions.create({
            model: "nvidia/nemotron-3-nano-30b-a3b:free",
            messages: [
                {
                    role: "system",
                    content: "You are an expert fitness trainer and program designer. You must respond with valid JSON only. Do not include any markdown, reasoning, or additional text."
                },
                {
                    role: "user",
                    content: prompt
                }
            ],
            temperature: 0.7,
            response_format: { type: "json_object" }
        })

        const content = completion.choices[0].message.content;

        if (!content) {
            console.error("No content generated", content);
            throw new Error("No content generated");
        }

        const planData = JSON.parse(content);

        return formatPlanResponse(planData, normalizedProfile);

    } catch (error) {
        console.error("Error generating training plan:", error);
        throw new Error("Failed to generate training plan");
    }
}

function formatPlanResponse(aiResponse: any, profile: UserProfile): Omit<TrainingPlan, "id" | "userId" | "version" | "createdAt"> {
    const plan: Omit<TrainingPlan, "id" | "userId" | "version" | "createdAt"> = {
        overview: {
            goal: aiResponse.overview?.goal || `Customized ${profile.goal} program`,
            frequency:
                aiResponse.overview?.frequency ||
                `${profile.daysPerWeek} days per week`,
            split: aiResponse.overview?.split || profile.preferredSplit,
            notes:
                aiResponse.overview?.notes ||
                "Follow the program consistently for best results.",
        },
        weeklySchedule: (aiResponse.weeklySchedule || []).map((day: any) => ({
            day: day.day || "Day",
            focus: day.focus || "Full Body",
            exercises: (day.exercises || []).map((ex: any) => ({
                name: ex.name || "Exercise",
                sets: ex.sets || 3,
                reps: ex.reps || "8-12",
                rest: ex.rest || "60-90 sec",
                rpe: ex.rpe || 7,
                notes: ex.notes,
                alternatives: ex.alternatives,
            })),
        })),
        progression:
            aiResponse.progression ||
            "Increase weight by 2.5-5lbs when you can complete all sets with good form. Track your progress weekly.",
    };
    return plan;
}

function buildPrompt(userProfile: UserProfile) {
    const goalMap: Record<string, string> = {
        bulk: "build muscle and gain size",
        cut: "lose fat and maintain muscle",
        recomp: "simultaneously lose fat and build muscle",
        strength: "build maximum strength",
        endurance: "improve cardiovascular endurance and stamina",
    };

    const experienceMap: Record<string, string> = {
        beginner: "little to no weightlifting experience",
        intermidiate: "1-3 years of consistent training experience",
        advanced: "3+ years of advanced training experience"
    }

    const equipmentMap: Record<string, string> = {
        full_gym: "full commercial gym with barbells, dumbbells, machines, and cardio equipment",
        home: "home gym with dumbbells, resistance bands, and basic equipment",
        dumbells: "dumbbells only, no other equipment available"
    }

    const splitMap: Record<string, string> = {
        full_body: "full body workout",
        upper_lower: "upper/lower split",
        ppl: "push/pull/legs split",
        custom: "custom split"
    }

    const injuryNotes = userProfile.injuries
        ? `
        IMPORTANT: The user has the following injuries or limitations:
        ${userProfile.injuries}
        
        Please design the program to avoid aggravating these conditions. Suggest modifications or alternative exercises where appropriate.
        `
        : "";

    return `Create a personalized ${userProfile.daysPerWeek}-day per week training plan for someone with the following profile:
  
    Goal: ${goalMap[userProfile.goal] || userProfile.goal}
    Experience Level: ${experienceMap[userProfile.experience] || userProfile.experience}
    Session Length: ${userProfile.sessionLength} minutes per session
    Equipment: ${equipmentMap[userProfile.equipment] || userProfile.equipment}
    Preferred Split: ${splitMap[userProfile.preferredSplit] || userProfile.preferredSplit}
    ${userProfile.injuries ? `Injuries/Limitations: ${userProfile.injuries}` : ""}

    Generate a complete training plan in JSON format with this exact structure:
    {
    "overview": {
        "goal": "brief description of the training goal",
        "frequency": "X days per week",
        "split": "training split name",
        "notes": "important notes about the program (2-3 sentences)"
    },
    "weeklySchedule": [
        {
        "day": "Monday",
        "focus": "muscle group or focus area",
        "exercises": [
            {
            "name": "Exercise Name",
            "sets": 4,
            "reps": "6-8",
            "rest": "2-3 min",
            "rpe": 8,
            "notes": "form cues or tips (optional)",
            "alternatives": ["Alternative 1", "Alternative 2"]
            }
        ]
        }
    ],
    "progression": "detailed progression strategy (2-3 sentences explaining how to progress)"
    }

    Requirements:
    - Create exactly ${userProfile.daysPerWeek} workout days
    - Each workout should fit within ${userProfile.sessionLength} minutes
    - Include 4-6 exercises per workout
    - RPE (Rate of Perceived Exertion) should be 6-9
    - Include compound movements for beginners/intermediate, advanced can have more isolation
    - Match the preferred split type: ${userProfile.preferredSplit}
    - ${userProfile.injuries ? `Avoid exercises that could aggravate: ${userProfile.injuries}` : ""}
    - Provide exercise alternatives where appropriate
    - Make it progressive and suitable for ${experienceMap[userProfile.experience] || userProfile.experience} level
    
    Return ONLY the JSON object (no markdown, no extra text).
    `;
}