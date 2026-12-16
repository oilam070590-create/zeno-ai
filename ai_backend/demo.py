import re


def scam_example(text):
    flags = [
        (r"\b(urgent|immediately|final warning|act now|suspend\w*|verify now|zudlik|срочно)\b", 25, "Pressure to act quickly"),
        (r"\b(password|verification code|one.time code|otp|pin|parol|пароль)\b", 35, "A request involving credentials or verification codes"),
        (r"\b(prize|gift card|wire transfer|pay now|winner|crypto|sovrin|приз)\b", 25, "A prize, unusual payment, or money request"),
        (r"https?://\S+|\bbit\.ly/\S+", 15, "A link whose destination has not been verified"),
    ]
    matches = [(weight, label) for pattern, weight, label in flags if re.search(pattern, text, re.I)]
    return {
        "riskScore": min(100, sum(weight for weight, _ in matches)),
        "redFlags": [label for _, label in matches] or ["No obvious warning signs matched in this example."],
        "nextStep": "Verify through the organization’s official app or website before clicking or sharing information.",
    }


STUDY_EXAMPLE = """Photosynthesis is how plants use light to make sugar. Leaves take in carbon dioxide, roots absorb water, and chlorophyll captures light. The plant stores energy in glucose and releases oxygen.

Think of a leaf as a tiny solar-powered kitchen. Sunlight supplies energy and water and carbon dioxide are the ingredients.

Quick quiz
1. What supplies the energy?
   A. Sunlight  B. Soil  C. Oxygen
2. Which gas do leaves take in?
   A. Oxygen  B. Carbon dioxide  C. Helium
3. What sugar does the plant make?
   A. Salt  B. Starch  C. Glucose"""


def sample_answer(mode, prompt, custom):
    if custom:
        return None
    if mode == "scam_guard":
        return scam_example(prompt)
    if mode == "study_coach":
        if not re.search(r"photosynth|fotosintez|фотосинтез", prompt, re.I):
            return "Try the photosynthesis example to see a lesson with three quiz questions.\n\n" + STUDY_EXAMPLE
        return STUDY_EXAMPLE
    if re.search(r"study|plan|exam|o‘qish|o'qish|imtihon|экзамен|уч[её]б", prompt, re.I):
        return "Try a 30-minute study session. Spend 5 minutes recalling what you already know, 15 minutes practicing the hardest topic, and 10 minutes answering questions from memory. Write down one thing to review tomorrow."
    return "Try asking for a 30-minute study plan. You can also use Study & Exam Coach for a photosynthesis quiz, Scam & Link Guard for a suspicious message, or Visual Study Aid for a water-cycle diagram."


def document_example(fmt):
    entry = {
        "title": "Water cycle study notes",
        "subtitle": "Zeno AI demo example",
    }
    steps = [
        ("Evaporation", "Sunlight warms surface water and turns some of it into water vapor."),
        ("Condensation", "Water vapor cools and forms tiny droplets in clouds."),
        ("Precipitation", "Water returns to Earth as rain, snow, sleet, or hail."),
        ("Collection", "Water gathers in rivers, lakes, oceans, and underground."),
    ]
    if fmt == "docx":
        entry["sections"] = [{"heading": heading, "paragraphs": [detail]} for heading, detail in steps]
    elif fmt == "pptx":
        entry["slides"] = [{"title": heading, "bullets": [detail]} for heading, detail in steps]
    else:
        entry.update(sheetName="Water cycle", columns=["Stage", "Description"], rows=steps)
    return entry
