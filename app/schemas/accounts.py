from pydantic import BaseModel, Field, field_validator
import re

class Credentials(BaseModel):
    email: str = Field(max_length=254)
    password: str = Field(min_length=8, max_length=128)

    @field_validator('email')
    @classmethod
    def valid_email(cls, value):
        value = value.strip().lower()
        if not re.fullmatch(r'[^\s@]+@[^\s@]+\.[^\s@]+', value):
            raise ValueError('請輸入有效的電子郵件')
        return value

class EmailOnly(BaseModel):
    email: str = Field(max_length=254)

    _email = field_validator("email")(Credentials.valid_email.__func__)

class Registration(EmailOnly):
    name: str = Field(min_length=1, max_length=40)

    @field_validator('name')
    @classmethod
    def valid_name(cls, value):
        if not value.strip():
            raise ValueError('請輸入名稱')
        return value.strip()
