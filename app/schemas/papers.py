from pydantic import BaseModel, Field

class Point(BaseModel):
    x: float = Field(ge=0,le=1)
    y: float = Field(ge=0,le=1)
    pressure: float = Field(default=0.5,ge=0,le=1)

class Rect(BaseModel):
    x: float = Field(ge=0,le=1)
    y: float = Field(ge=0,le=1)
    width: float = Field(ge=0,le=1)
    height: float = Field(ge=0,le=1)

class Annotation(BaseModel):
    id: str = Field(max_length=100)
    text: str = Field(default='',max_length=20000)
    comment: str = Field(default='', max_length=20000)
    type: str = Field(pattern='^(highlight|comment|ink)$')
    brush: str = Field(default='pen',pattern='^(pen|marker)$')
    shape: str | None = Field(default=None,pattern='^(line|dashed|arrow|double-arrow|rectangle|square|ellipse|circle|triangle|diamond|star|bubble)$')
    page: int = Field(default=1,ge=1,le=100000)
    color: str = Field(default='#315f9f',pattern='^#[0-9a-fA-F]{6}$')
    width: float = Field(default=0.003,ge=0.0001,le=0.05)
    points: list[Point] = Field(default_factory=list,max_length=10000)
    rects: list[Rect] = Field(default_factory=list,max_length=500)

class PaperUpdate(BaseModel):
    notes: str = Field(default='', max_length=500000)
    notes_html: str = Field(default='',max_length=1000000)
    annotations: list[Annotation] = Field(default_factory=list, max_length=2000)
    star: bool = False
    progress: int = Field(default=0, ge=0, le=100)
    lastOpened: int = Field(default=0, ge=0)


class FolderInput(BaseModel):
    name: str = Field(min_length=1, max_length=80)

class PaperFolderInput(BaseModel):
    folder_id: str | None = Field(default=None, max_length=100)
