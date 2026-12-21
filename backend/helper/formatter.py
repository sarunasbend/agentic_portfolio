"""Cleans text"""
class Formatter:
    @staticmethod
    def cleanText(text : str) -> str:
        out = text
        if ("\n" in text):
            out = text.replace("\n", " ")

        return out    