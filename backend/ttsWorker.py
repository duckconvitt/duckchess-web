import asyncio
import base64
import json
import socket
import sys
import threading
import aiohttp
import edge_tts

write_lock = threading.Lock()


def emit(payload: dict) -> None:
    line = json.dumps(payload, ensure_ascii=True)
    with write_lock:
        sys.stdout.write(line + "\n")
        sys.stdout.flush()


async def handle_request(req: dict, connector: aiohttp.TCPConnector) -> None:
    req_id = req.get("id")
    text = req.get("text", "")
    voice = req.get("voice", "vi-VN-HoaiMyNeural")
    rate = req.get("rate", "+0%")

    if not req_id or not text:
        if req_id:
            emit({"id": req_id, "error": "Missing text"})
        return

    last_err = None
    for attempt in range(2):
        got_audio = False
        try:
            comm = edge_tts.Communicate(text, voice, rate=rate, connector=connector)
            async for msg in comm.stream():
                if msg.get("type") == "audio":
                    data = msg.get("data")
                    if data:
                        got_audio = True
                        emit({
                            "id": req_id,
                            "chunk": base64.b64encode(data).decode("ascii"),
                        })
            if got_audio:
                emit({"id": req_id, "done": True})
                return
            last_err = RuntimeError("No audio frames received from edge_tts")
        except Exception as exc:
            last_err = exc
            if got_audio:
                emit({"id": req_id, "done": True})
                return
        if attempt == 0:
            await asyncio.sleep(0.2)

    emit({"id": req_id, "error": str(last_err or "TTS synthesis failed")})


def stdin_reader(loop: asyncio.AbstractEventLoop, queue: asyncio.Queue) -> None:
    for raw_line in sys.stdin:
        line = raw_line.strip()
        if not line:
            continue
        try:
            req = json.loads(line)
            loop.call_soon_threadsafe(queue.put_nowait, req)
        except Exception:
            continue
    loop.call_soon_threadsafe(queue.put_nowait, None)


async def main() -> None:
    loop = asyncio.get_running_loop()
    queue: asyncio.Queue = asyncio.Queue()
    connector = aiohttp.TCPConnector(family=socket.AF_INET, keepalive_timeout=120)

    reader_thread = threading.Thread(
        target=stdin_reader,
        args=(loop, queue),
        daemon=True,
    )
    reader_thread.start()

    emit({"ready": True})

    active_tasks = set()
    try:
        while True:
            req = await queue.get()
            if req is None:
                break
            task = asyncio.create_task(handle_request(req, connector))
            active_tasks.add(task)
            task.add_done_callback(active_tasks.discard)

        if active_tasks:
            await asyncio.gather(*active_tasks, return_exceptions=True)
    finally:
        await connector.close()


if __name__ == "__main__":
    asyncio.run(main())
