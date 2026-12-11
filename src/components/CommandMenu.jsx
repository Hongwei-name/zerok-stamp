import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Command as System, Image, Moon, Sun, Stamp } from 'lucide-react';
import { useTheme } from '../context/ThemeProvider.jsx';
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from './ui/command.tsx';

function CommandMenu({ open, onOpenChange }) {
  const navigate = useNavigate();
  const { setTheme } = useTheme();

  function run(action) {
    onOpenChange(false);
    action();
  }

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange} title="工具箱搜索" description="搜索工具或主题设置">
      <CommandInput placeholder="搜索工具或主题…" />
      <CommandList>
        <CommandEmpty>没有匹配的结果</CommandEmpty>
        <CommandGroup heading="工具">
          <CommandItem value="图标转换 图片格式" onSelect={() => run(() => navigate('/tools/convert'))}>
            <Image />
            <span>图标格式转换</span>
          </CommandItem>
          <CommandItem value="PDF 盖章 合同" onSelect={() => run(() => navigate('/tools/stamp'))}>
            <Stamp />
            <span>PDF 批量盖章</span>
          </CommandItem>
        </CommandGroup>
        <CommandGroup heading="主题">
          <CommandItem value="浅色主题 light" onSelect={() => run(() => setTheme('light'))}>
            <Sun />
            <span>浅色主题</span>
          </CommandItem>
          <CommandItem value="深色主题 dark" onSelect={() => run(() => setTheme('dark'))}>
            <Moon />
            <span>深色主题</span>
          </CommandItem>
          <CommandItem value="系统主题 system" onSelect={() => run(() => setTheme('system'))}>
            <System />
            <span>跟随系统</span>
          </CommandItem>
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}

export default CommandMenu;
