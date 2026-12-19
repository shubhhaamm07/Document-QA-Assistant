import os
from pathlib import Path

from dotenv import load_dotenv
from google import genai

load_dotenv(Path(__file__).with_name(".env"))


def main():
    with genai.Client(
        api_key=os.environ["GEMINI_API_KEY"]
    ) as client:
        response = client.interactions.create(
            model=os.environ["GEMINI_MODEL"],
            input="Explain photosynthesis in two simple sentences."
        )

        print(response.output_text)


if __name__ == "__main__":
    main()