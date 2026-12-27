import { text } from "../../utils/http.js";
import { answerHarvestQuestion } from "./ai.service.js";

export async function askHarvestAssistant(req, res) {
  const question = text(req.body.question, "Question", 500);
  res.json(await answerHarvestQuestion(req.app.locals.db, question));
}
