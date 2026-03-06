import { Router, type Request, type Response } from "express";
import { prisma } from "../lib/prisma";

export const profileRouter = Router();

profileRouter.post("/", async (req: Request, res: Response) => {
    try {
        const { userId, ...profileData } = req.body;

        if (!userId) {
            return res.status(400).json({ error: "User ID is required" });
        }

        const {
            goal,
            experience,
            daysPerWeek,
            sessionLength,
            equipment,
            preferredSplit,
            injuries,
        } = profileData;



        if (!goal || !experience || !daysPerWeek || !sessionLength || !equipment || !preferredSplit) {
            return res.status(400).json({ error: "Missing required fields" });
        }

        await prisma.user_profiles.upsert({
            where: { user_id: userId },
            update: {
                goal: goal,
                experience: experience,
                daysPerWeek: daysPerWeek,
                sessionLength: sessionLength,
                equipment: equipment,
                preferredSplit: preferredSplit,
                injuries: injuries || null,
                updated_at: new Date(),
            },
            create: {
                user_id: userId,
                goal: goal,
                experience: experience,
                daysPerWeek: daysPerWeek,
                sessionLength: sessionLength,
                equipment: equipment,
                preferredSplit: preferredSplit,
                injuries: injuries || null,
            },
        });


        res.status(200).json({ message: "Profile saved successfully" });
    } catch (error) {
        console.error("Error saving profile:", error);
        res.status(500).json({ message: "Failed to save profile" });
    }
});


