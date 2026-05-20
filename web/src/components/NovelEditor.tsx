import { useEffect, useMemo, useRef } from 'react';
import { 
  EditorRoot, 
  EditorContent, 
  EditorBubble, 
  EditorBubbleItem,
  EditorCommand,
  EditorCommandEmpty,
  EditorCommandList,
  EditorCommandItem,
  Command,
  renderItems,
  Placeholder,
  StarterKit,
  TaskItem,
  TaskList,
  TiptapUnderline,
  TiptapLink,
  useEditor
} from 'novel';
import { Markdown } from 'tiptap-markdown';

import { 
  Heading1, Heading2, Heading3, 
  List, ListOrdered, CheckSquare, 
  TextQuote, Code, Minus,
  Bold, Italic, Strikethrough, Underline as UnderlineIcon
} from 'lucide-react';

const suggestionItems = [
  {
    title: 'Heading 1',
    description: 'Big section heading.',
    icon: <Heading1 size={16} />,
    searchTerms: ['h1', 'heading', 'large'],
    command: ({ editor, range }: any) => {
      editor.chain().focus().deleteRange(range).setNode('heading', { level: 1 }).run();
    }
  },
  {
    title: 'Heading 2',
    description: 'Medium section heading.',
    icon: <Heading2 size={16} />,
    searchTerms: ['h2', 'heading', 'medium'],
    command: ({ editor, range }: any) => {
      editor.chain().focus().deleteRange(range).setNode('heading', { level: 2 }).run();
    }
  },
  {
    title: 'Heading 3',
    description: 'Small section heading.',
    icon: <Heading3 size={16} />,
    searchTerms: ['h3', 'heading', 'small'],
    command: ({ editor, range }: any) => {
      editor.chain().focus().deleteRange(range).setNode('heading', { level: 3 }).run();
    }
  },
  {
    title: 'Bullet List',
    description: 'Create a simple bulleted list.',
    icon: <List size={16} />,
    searchTerms: ['unordered', 'point', 'list'],
    command: ({ editor, range }: any) => {
      editor.chain().focus().deleteRange(range).toggleBulletList().run();
    }
  },
  {
    title: 'Numbered List',
    description: 'Create a list with numbering.',
    icon: <ListOrdered size={16} />,
    searchTerms: ['ordered', 'number', 'list'],
    command: ({ editor, range }: any) => {
      editor.chain().focus().deleteRange(range).toggleOrderedList().run();
    }
  },
  {
    title: 'Todo List',
    description: 'Track tasks with a to-do list.',
    icon: <CheckSquare size={16} />,
    searchTerms: ['todo', 'task', 'checklist'],
    command: ({ editor, range }: any) => {
      editor.chain().focus().deleteRange(range).toggleTaskList().run();
    }
  },
  {
    title: 'Blockquote',
    description: 'Capture a quote or highlight text.',
    icon: <TextQuote size={16} />,
    searchTerms: ['quote', 'blockquote'],
    command: ({ editor, range }: any) => {
      editor.chain().focus().deleteRange(range).toggleBlockquote().run();
    }
  },
  {
    title: 'Code Block',
    description: 'Write a block of code.',
    icon: <Code size={16} />,
    searchTerms: ['codeblock', 'pre'],
    command: ({ editor, range }: any) => {
      editor.chain().focus().deleteRange(range).toggleCodeBlock().run();
    }
  },
  {
    title: 'Divider',
    description: 'Insert a horizontal rule.',
    icon: <Minus size={16} />,
    searchTerms: ['divider', 'hr', 'horizontal'],
    command: ({ editor, range }: any) => {
      editor.chain().focus().deleteRange(range).setHorizontalRule().run();
    }
  }
];

// Helper observer to sync external changes to the editor
const EditorSync = ({ 
  initialMarkdown, 
  onChange 
}: { 
  initialMarkdown: string;
  onChange: (markdown: string) => void;
}) => {
  const { editor } = useEditor();
  const isFirstMount = useRef(true);

  // Sync editor updates out to parent
  useEffect(() => {
    if (!editor) return;

    const handleUpdate = () => {
      const markdown = editor.storage.markdown.getMarkdown();
      onChange(markdown);
    };

    editor.on('update', handleUpdate);
    return () => {
      editor.off('update', handleUpdate);
    };
  }, [editor, onChange]);

  // Sync parent changes back into editor (e.g. changing active page in sidebar)
  useEffect(() => {
    if (!editor) return;

    if (isFirstMount.current) {
      isFirstMount.current = false;
      editor.commands.setContent(initialMarkdown, false);
      return;
    }

    const currentMarkdown = editor.storage.markdown.getMarkdown();
    if (initialMarkdown !== currentMarkdown) {
      // Set content without adding to history to prevent breaking undo/redo stacks
      editor.commands.setContent(initialMarkdown, false);
    }
  }, [initialMarkdown, editor]);

  return null;
};

interface NovelEditorProps {
  initialMarkdown: string;
  onChange: (markdown: string) => void;
}

export default function NovelEditor({ initialMarkdown, onChange }: NovelEditorProps) {
  const slashCommand = useMemo(() => {
    return Command.configure({
      suggestion: {
        items: () => suggestionItems,
        render: renderItems,
      }
    });
  }, []);

  const extensions = useMemo(() => {
    return [
      StarterKit.configure({
        codeBlock: false,
      }),
      Markdown as any,
      TiptapUnderline,
      TiptapLink.configure({
        HTMLAttributes: {
          class: 'text-zinc-400 underline underline-offset-4 cursor-pointer hover:text-zinc-200 transition-colors',
        }
      }),
      TaskList.configure({
        HTMLAttributes: {
          class: 'not-prose pl-2',
        },
      }),
      TaskItem.configure({
        HTMLAttributes: {
          class: 'flex items-start my-1 gap-2',
        },
        nested: true,
      }),
      Placeholder.configure({
        placeholder: "Press '/' for commands..."
      }),
      slashCommand
    ] as any[];
  }, [slashCommand]);

  return (
    <div className="novel-editor-wrapper">
      <EditorRoot>
        <EditorContent
          extensions={extensions}
          className="novel-editor-content"
          editorProps={{
            attributes: {
              class: 'prose prose-invert focus:outline-none max-w-none min-h-[400px] text-zinc-100 font-sans leading-relaxed'
            }
          }}
        >
          {/* Synchronizer component */}
          <EditorSync initialMarkdown={initialMarkdown} onChange={onChange} />

          {/* Slash Commands Dropdown */}
          <EditorCommand className="z-50 h-auto max-h-[300px] w-64 overflow-y-auto rounded-lg border border-zinc-800 bg-zinc-950 px-1 py-1.5 shadow-2xl transition-all">
            <EditorCommandEmpty className="px-2 py-1.5 text-xs text-zinc-500 font-medium">
              No results found
            </EditorCommandEmpty>
            <EditorCommandList>
              {suggestionItems.map((item) => (
                <EditorCommandItem
                  value={item.title}
                  onCommand={(val) => item.command(val)}
                  className="flex w-full items-center gap-3 rounded-md px-2 py-1.5 text-left text-xs text-zinc-300 hover:bg-zinc-900 aria-selected:bg-zinc-900 aria-selected:text-white cursor-pointer transition-colors"
                  key={item.title}
                >
                  <div className="flex h-7 w-7 items-center justify-center rounded border border-zinc-800 bg-zinc-900 text-zinc-400">
                    {item.icon}
                  </div>
                  <div>
                    <p className="font-semibold text-zinc-200">{item.title}</p>
                    <p className="text-[10px] text-zinc-500 font-normal">{item.description}</p>
                  </div>
                </EditorCommandItem>
              ))}
            </EditorCommandList>
          </EditorCommand>

          {/* Bubble Selection Menu */}
          <EditorBubble className="flex w-fit max-w-[90vw] overflow-hidden rounded-md border border-zinc-800 bg-zinc-950 p-1 shadow-2xl gap-0.5">
            <EditorBubbleItem
              onSelect={(editor) => editor.chain().focus().toggleBold().run()}
              className="flex h-7 w-7 items-center justify-center rounded text-zinc-400 hover:bg-zinc-900 hover:text-white transition-colors cursor-pointer"
            >
              <Bold size={13} />
            </EditorBubbleItem>
            <EditorBubbleItem
              onSelect={(editor) => editor.chain().focus().toggleItalic().run()}
              className="flex h-7 w-7 items-center justify-center rounded text-zinc-400 hover:bg-zinc-900 hover:text-white transition-colors cursor-pointer"
            >
              <Italic size={13} />
            </EditorBubbleItem>
            <EditorBubbleItem
              onSelect={(editor) => (editor.chain().focus() as any).toggleUnderline().run()}
              className="flex h-7 w-7 items-center justify-center rounded text-zinc-400 hover:bg-zinc-900 hover:text-white transition-colors cursor-pointer"
            >
              <UnderlineIcon size={13} />
            </EditorBubbleItem>
            <EditorBubbleItem
              onSelect={(editor) => editor.chain().focus().toggleStrike().run()}
              className="flex h-7 w-7 items-center justify-center rounded text-zinc-400 hover:bg-zinc-900 hover:text-white transition-colors cursor-pointer"
            >
              <Strikethrough size={13} />
            </EditorBubbleItem>
            <EditorBubbleItem
              onSelect={(editor) => editor.chain().focus().toggleCode().run()}
              className="flex h-7 w-7 items-center justify-center rounded text-zinc-400 hover:bg-zinc-900 hover:text-white transition-colors cursor-pointer"
            >
              <Code size={13} />
            </EditorBubbleItem>
          </EditorBubble>
        </EditorContent>
      </EditorRoot>
    </div>
  );
}
