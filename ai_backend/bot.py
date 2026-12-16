import asyncio
import os

import httpx
from aiogram import Bot, Dispatcher, F, Router
from aiogram.exceptions import TelegramAPIError
from aiogram.filters import CommandStart
from aiogram.fsm.context import FSMContext
from aiogram.types import CallbackQuery, InlineKeyboardButton, InlineKeyboardMarkup, Message
from dotenv import load_dotenv

MODES = {
    "study_coach": ("Study Helper", "Send a topic. I’ll explain it and give you three quiz questions."),
    "scam_guard": ("Scam Checker", "Paste a suspicious message or link. Remove personal details first."),
    "general_chat": ("Ask AI", "Send a question to Zeno AI."),
}
router = Router()


def mode_buttons():
    return InlineKeyboardMarkup(inline_keyboard=[
        [InlineKeyboardButton(text=label, callback_data=f"mode:{mode}")]
        for mode, (label, _) in MODES.items()
    ])


@router.message(CommandStart())
async def start(message: Message, state: FSMContext):
    await state.clear()
    await message.answer("Welcome to Zeno AI. Choose a mode.", reply_markup=mode_buttons())


@router.callback_query(F.data.startswith("mode:"))
async def select_mode(query: CallbackQuery, state: FSMContext):
    mode = query.data.removeprefix("mode:")
    if mode not in MODES:
        await query.answer("Choose a listed mode.")
        return
    await state.update_data(mode=mode, next_request=0)
    await query.answer()
    if isinstance(query.message, Message):
        await query.message.answer(MODES[mode][1])


@router.message(F.text)
async def ask(message: Message, state: FSMContext, client: httpx.AsyncClient):
    data = await state.get_data()
    mode = data.get("mode", "general_chat")
    prompt = message.text.strip()
    if not prompt or len(prompt) > 8000:
        await message.answer("Please send a message of 1–8,000 characters.")
        return
    now = asyncio.get_running_loop().time()
    if now < data.get("next_request", 0):
        await message.answer("Please wait a few seconds before sending another message.")
        return
    await state.update_data(next_request=now + 5)
    try:
        response = await client.post("api/bot/ask", json={"mode": mode, "prompt": prompt})
        response.raise_for_status()
        reply = response.json()["reply"]
    except (httpx.HTTPError, KeyError, ValueError):
        await message.answer("Zeno AI is temporarily unavailable. Try again later.")
        return

    # Telegram's limit applies to UTF-16 code units.
    while reply:
        part = reply[:1800]
        await message.answer(part, link_preview_options={"is_disabled": True})
        reply = reply[len(part):]


@router.message()
async def text_only(message: Message):
    await message.answer("Please send a text message.", reply_markup=mode_buttons())


async def main():
    load_dotenv()
    base = os.getenv("ZENO_API_URL", "http://127.0.0.1:3000").rstrip("/") + "/"
    token, secret = os.getenv("TELEGRAM_BOT_TOKEN"), os.getenv("BOT_API_SECRET")
    if not token or not secret:
        raise SystemExit("Set TELEGRAM_BOT_TOKEN and BOT_API_SECRET before starting the bot.")
    dispatcher = Dispatcher()
    dispatcher.include_router(router)
    async with (
        Bot(token=token) as bot,
        httpx.AsyncClient(base_url=base, headers={"x-bot-secret": secret}, timeout=150) as client,
    ):
        await dispatcher.start_polling(bot, client=client, close_bot_session=False)


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except TelegramAPIError:
        raise SystemExit("Unable to connect to Telegram. Check the bot configuration.") from None
