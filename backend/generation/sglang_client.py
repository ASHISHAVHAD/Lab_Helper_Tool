"""
generation/sglang_client.py
SGLang exposes an OpenAI-compatible /v1 endpoint.
We use LangChain's ChatOpenAI wrapper pointed at that endpoint.
"""
import logging
from typing import Generator, List

from langchain_core.messages import AIMessage, HumanMessage, SystemMessage
from langchain_openai import ChatOpenAI

from config import settings

logger = logging.getLogger(__name__)


def _build_llm(streaming: bool = False) -> ChatOpenAI:
    return ChatOpenAI(
        base_url=settings.SGLANG_BASE_URL,
        api_key=settings.SGLANG_API_KEY,
        model=settings.SGLANG_MODEL,
        temperature=settings.SGLANG_TEMPERATURE,
        max_tokens=settings.SGLANG_MAX_TOKENS,
        streaming=streaming,
    )


def _build_messages(
    system_prompt: str,
    history: List[dict],
    user_query: str,
) -> list:
    """
    Assemble the message list consumed by ChatOpenAI.invoke / .stream.

    history: list of {"role": "user"|"assistant", "content": "..."}
    """
    msgs = [SystemMessage(content=system_prompt)]
    for msg in history:
        if msg["role"] == "user":
            msgs.append(HumanMessage(content=msg["content"]))
        else:
            msgs.append(AIMessage(content=msg["content"]))
    msgs.append(HumanMessage(content=user_query))
    return msgs


def generate_response(
    system_prompt: str,
    history: List[dict],
    user_query: str,
) -> str:
    """Synchronous inference — returns the complete response string."""
    llm = _build_llm(streaming=False)
    messages = _build_messages(system_prompt, history, user_query)
    try:
        response = llm.invoke(messages)
        return response.content
    except Exception as e:
        logger.error("SGLang inference error: %s", e)
        raise RuntimeError(f"LLM generation failed: {e}") from e


def generate_response_stream(
    system_prompt: str,
    history: List[dict],
    user_query: str,
) -> Generator[str, None, None]:
    """Streaming inference — yields text chunks as they arrive."""
    llm = _build_llm(streaming=True)
    messages = _build_messages(system_prompt, history, user_query)
    for chunk in llm.stream(messages):
        if chunk.content:
            yield chunk.content
